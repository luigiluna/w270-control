//! BLE transport: scan, connect, one-at-a-time request/response, telemetry stream.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::Duration;

use btleplug::api::{
    Central, CentralEvent, Characteristic, Manager as _, Peripheral as _, ScanFilter, WriteType,
};
use btleplug::platform::{Adapter, Manager, Peripheral, PeripheralId};
use futures::StreamExt;
use serde::Serialize;
use tokio::sync::{oneshot, Mutex};
use tokio::task::AbortHandle;

use crate::protocol::{self, Telemetry};

pub type Res<T> = Result<T, String>;

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

#[derive(Serialize, Clone, Debug)]
pub struct Found {
    pub id: String,
    pub name: String,
    pub rssi: Option<i16>,
}

/// The command waiting for a reply: (bytes the reply must start with, where to deliver it).
type PendingSlot = Option<(Vec<u8>, oneshot::Sender<Vec<u8>>)>;
type Pending = Arc<StdMutex<PendingSlot>>;

pub struct Wheel {
    pub name: String,
    periph: Peripheral,
    write_char: Characteristic,
    pending: Pending,
    busy: Mutex<()>,
    /// Cleared by the link watcher when the wheel drops the connection.
    alive: Arc<AtomicBool>,
    /// Whether live test mode (`54 01`) may be on, so it can be turned off before disconnecting.
    test_mode: AtomicBool,
    /// Notification reader and link watcher; aborted on disconnect/drop so they never outlive
    /// this connection (otherwise a manual disconnect + reconnect could leave a stale watcher
    /// that fires `on_disconnect` for the new session).
    tasks: StdMutex<Vec<AbortHandle>>,
}

pub async fn adapter() -> Res<Adapter> {
    let manager = Manager::new().await.map_err(err)?;
    manager
        .adapters()
        .await
        .map_err(err)?
        .into_iter()
        .next()
        .ok_or_else(|| "No Bluetooth adapter found".to_string())
}

pub async fn scan(adapter: &Adapter, seconds: u64) -> Res<Vec<Found>> {
    adapter.start_scan(ScanFilter::default()).await.map_err(err)?;
    let mut found: Vec<Found> = Vec::new();
    let mut deadline = tokio::time::Instant::now() + Duration::from_secs(seconds);
    while tokio::time::Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(500)).await;
        for p in adapter.peripherals().await.map_err(err)? {
            let Ok(Some(props)) = p.properties().await else { continue };
            let Some(name) = props.local_name else { continue };
            if !name.to_uppercase().starts_with(protocol::NAME_PREFIX) {
                continue;
            }
            let id = p.id().to_string();
            if !found.iter().any(|f| f.id == id) {
                found.push(Found { id, name, rssi: props.rssi });
            }
        }
        if !found.is_empty() {
            // give a little extra time (one more poll) for a second wheel, then stop early
            deadline = deadline.min(tokio::time::Instant::now() + Duration::from_millis(700));
        }
    }
    let _ = adapter.stop_scan().await;
    Ok(found)
}

async fn find_peripheral(adapter: &Adapter, id: &str) -> Res<Peripheral> {
    for p in adapter.peripherals().await.map_err(err)? {
        if p.id().to_string() == id {
            return Ok(p);
        }
    }
    Err("Wheel not found — please scan again".into())
}

impl Wheel {
    /// Connects and starts forwarding notifications. `on_telemetry` receives live test-mode frames,
    /// `on_disconnect` fires once if the link drops.
    pub async fn connect<T, D>(adapter: &Adapter, id: &str, on_telemetry: T, on_disconnect: D) -> Res<Arc<Wheel>>
    where
        T: Fn(Telemetry) + Send + Sync + 'static,
        D: FnOnce() + Send + 'static,
    {
        let periph = find_peripheral(adapter, id).await?;
        let name = periph
            .properties()
            .await
            .ok()
            .flatten()
            .and_then(|p| p.local_name)
            .unwrap_or_else(|| "FFB WHEEL".into());

        let mut last = String::new();
        for _ in 0..3 {
            match periph.connect().await {
                Ok(()) => {
                    last.clear();
                    break;
                }
                Err(e) => {
                    last = e.to_string();
                    tokio::time::sleep(Duration::from_millis(500)).await;
                }
            }
        }
        if !last.is_empty() {
            return Err(format!("Could not connect: {last}. Is the phone app still connected to the wheel?"));
        }
        periph.discover_services().await.map_err(err)?;
        let chars = periph.characteristics();
        let write_char = chars
            .iter()
            .find(|c| c.uuid == protocol::CHAR_WRITE && c.service_uuid == protocol::SERVICE)
            .cloned()
            .ok_or("Write characteristic (ffe1) not found")?;
        let notify_char = chars
            .iter()
            .find(|c| c.uuid == protocol::CHAR_NOTIFY && c.service_uuid == protocol::SERVICE)
            .cloned()
            .ok_or("Notify characteristic (ffe2) not found")?;
        periph.subscribe(&notify_char).await.map_err(err)?;

        let pending: Pending = Arc::new(StdMutex::new(None));
        let mut stream = periph.notifications().await.map_err(err)?;
        let pending_rx = pending.clone();
        let reader = tokio::spawn(async move {
            while let Some(n) = stream.next().await {
                let v = n.value;
                if protocol::is_telemetry(&v) {
                    if let Some(t) = protocol::parse_telemetry(&v) {
                        on_telemetry(t);
                    }
                    continue;
                }
                let mut slot = pending_rx.lock().unwrap_or_else(|e| e.into_inner());
                if matches!(slot.as_ref(), Some((want, _)) if !want.is_empty() && v.starts_with(want)) {
                    if let Some((_, tx)) = slot.take() {
                        let _ = tx.send(v);
                    }
                }
            }
        });

        // watch for link loss
        let pid: PeripheralId = periph.id();
        let alive = Arc::new(AtomicBool::new(true));
        let alive_w = alive.clone();
        let mut events = match adapter.events().await {
            Ok(e) => e,
            Err(e) => {
                reader.abort();
                return Err(err(e));
            }
        };
        let watcher = tokio::spawn(async move {
            while let Some(ev) = events.next().await {
                if let CentralEvent::DeviceDisconnected(id) = ev {
                    if id == pid {
                        alive_w.store(false, Ordering::SeqCst);
                        on_disconnect();
                        break;
                    }
                }
            }
        });

        Ok(Arc::new(Wheel {
            name,
            periph,
            write_char,
            pending,
            busy: Mutex::new(()),
            alive,
            test_mode: AtomicBool::new(false),
            tasks: StdMutex::new(vec![reader.abort_handle(), watcher.abort_handle()]),
        }))
    }

    /// Sends one command and waits for its reply (same opcode | 0x80). Retries like the official app.
    pub async fn request(&self, cmd: Vec<u8>) -> Res<Vec<u8>> {
        let Some(&op) = cmd.first() else { return Err("empty command".into()) };
        let _guard = self.busy.lock().await;
        let want = protocol::reply_prefix(&cmd);
        for attempt in 0..3u64 {
            let (tx, rx) = oneshot::channel();
            *self.pending() = Some((want.clone(), tx));
            if let Err(e) = self.periph.write(&self.write_char, &cmd, WriteType::WithResponse).await {
                *self.pending() = None;
                return Err(err(e));
            }
            let wait = Duration::from_millis(800 + attempt * 700);
            if let Ok(Ok(reply)) = tokio::time::timeout(wait, rx).await {
                return Ok(reply);
            }
        }
        *self.pending() = None;
        Err(format!("The wheel did not answer command {op:02x}"))
    }

    fn pending(&self) -> std::sync::MutexGuard<'_, PendingSlot> {
        self.pending.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// False once the wheel dropped the link on its own.
    pub fn is_alive(&self) -> bool {
        self.alive.load(Ordering::SeqCst)
    }

    /// Turns live test mode (telemetry stream) on/off, remembering it for `disconnect`.
    pub async fn set_test_mode(&self, on: bool) -> Res<()> {
        if on {
            // mark first: the wheel may switch it on even if the reply gets lost
            self.test_mode.store(true, Ordering::SeqCst);
        }
        self.request(protocol::cmd_test_mode(on)).await?;
        if !on {
            self.test_mode.store(false, Ordering::SeqCst);
        }
        Ok(())
    }

    fn abort_tasks(&self) {
        for t in self.tasks.lock().unwrap_or_else(|e| e.into_inner()).drain(..) {
            t.abort();
        }
    }

    /// Leaves test mode if needed, stops the background tasks (so no `on_disconnect` fires for a
    /// disconnect we asked for) and drops the BLE link.
    pub async fn disconnect(&self) {
        if self.test_mode.swap(false, Ordering::SeqCst) && self.is_alive() {
            let _ = tokio::time::timeout(Duration::from_millis(2500), self.request(protocol::cmd_test_mode(false))).await;
        }
        self.abort_tasks();
        let _ = self.periph.disconnect().await;
    }
}

impl Drop for Wheel {
    fn drop(&mut self) {
        self.abort_tasks();
    }
}
