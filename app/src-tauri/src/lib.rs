mod ble;
mod ffb;
mod presets;
mod protocol;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;

use btleplug::platform::Adapter;
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, RunEvent, State};
use tokio::sync::Mutex;

use ble::{Found, Res, Wheel};
use protocol::{Curve, DeviceState, Forces, Settings};

#[derive(Default)]
struct AppState {
    adapter: Mutex<Option<Adapter>>,
    conn: Mutex<Option<Conn>>,
    /// Incremented per connection, so a link-loss callback only clears its own connection.
    next_id: AtomicU64,
    /// USB force feedback simulation, while it is on (see ffb.rs)
    sim: std::sync::Mutex<Option<ffb::Sim>>,
}

struct Conn {
    id: u64,
    wheel: Arc<Wheel>,
    mode: u8,
}

#[derive(Serialize)]
struct WheelInfo {
    name: String,
    state: DeviceState,
    settings: Settings,
    /// throttle, brake, clutch
    curves: Vec<Curve>,
}

async fn adapter(st: &AppState) -> Res<Adapter> {
    let mut a = st.adapter.lock().await;
    if a.is_none() {
        *a = Some(ble::adapter().await?);
    }
    Ok(a.clone().unwrap())
}

async fn current(st: &AppState) -> Res<(Arc<Wheel>, u8)> {
    st.conn
        .lock()
        .await
        .as_ref()
        .map(|c| (c.wheel.clone(), c.mode))
        .ok_or_else(|| "Wheel not connected".to_string())
}

async fn read_settings_from(w: &Wheel, mode: u8) -> Res<Settings> {
    let r = w.request(protocol::cmd_read_profile(mode, 2)).await?;
    protocol::parse_settings(&r).ok_or_else(|| format!("Unexpected reply: {r:02x?}"))
}

async fn read_info(w: &Wheel) -> Res<(WheelInfo, u8)> {
    let r = w.request(protocol::cmd_read_state()).await?;
    let state = protocol::parse_state(&r).ok_or_else(|| format!("Invalid state reply: {r:02x?}"))?;
    let mode = if state.mode == 0 { 1 } else { state.mode };
    let settings = read_settings_from(w, mode).await?;
    let mut curves = Vec::new();
    for block in 3..=5 {
        let r = w.request(protocol::cmd_read_profile(mode, block)).await?;
        curves.push(protocol::parse_curve(&r).unwrap_or_default());
    }
    Ok((WheelInfo { name: w.name.clone(), state, settings, curves }, mode))
}

#[tauri::command]
async fn scan(st: State<'_, AppState>) -> Res<Vec<Found>> {
    let a = adapter(&st).await?;
    ble::scan(&a, 8).await
}

#[tauri::command]
async fn connect(app: AppHandle, st: State<'_, AppState>, id: String) -> Res<WheelInfo> {
    if let Some(old) = st.conn.lock().await.take() {
        old.wheel.disconnect().await;
    }
    let a = adapter(&st).await?;
    let conn_id = st.next_id.fetch_add(1, Ordering::Relaxed);
    let app_t = app.clone();
    let app_d = app.clone();
    let wheel = Wheel::connect(
        &a,
        &id,
        move |t| {
            let _ = app_t.emit("telemetry", t);
        },
        move || {
            // The wheel dropped the link: forget this connection (if still current) so later
            // commands fail fast with "not connected" instead of timing out on a dead link.
            tauri::async_runtime::spawn(async move {
                let st = app_d.state::<AppState>();
                let mut conn = st.conn.lock().await;
                if conn.as_ref().is_some_and(|c| c.id == conn_id) {
                    *conn = None;
                }
                drop(conn);
                let _ = app_d.emit("disconnected", ());
            });
        },
    )
    .await?;
    let (info, mode) = match read_info(&wheel).await {
        Ok(v) if wheel.is_alive() => v,
        Ok(_) => return Err("The connection to the wheel dropped".into()),
        Err(e) => {
            wheel.disconnect().await;
            return Err(e);
        }
    };
    *st.conn.lock().await = Some(Conn { id: conn_id, wheel, mode });
    Ok(info)
}

#[tauri::command]
async fn disconnect(st: State<'_, AppState>) -> Res<()> {
    if let Some(c) = st.conn.lock().await.take() {
        c.wheel.disconnect().await;
    }
    Ok(())
}

#[tauri::command]
async fn read_settings(st: State<'_, AppState>) -> Res<Settings> {
    let (w, mode) = current(&st).await?;
    read_settings_from(&w, mode).await
}

#[tauri::command]
async fn set_angle(st: State<'_, AppState>, angle: u16) -> Res<()> {
    let (w, _) = current(&st).await?;
    w.request(protocol::cmd_set_angle(angle)).await.map(|_| ())
}

#[tauri::command]
async fn set_ffb(st: State<'_, AppState>, ffb: u8, reverse: bool) -> Res<()> {
    let (w, mode) = current(&st).await?;
    w.request(protocol::cmd_set_ffb(mode, ffb, reverse)).await.map(|_| ())
}

#[tauri::command]
async fn set_forces(st: State<'_, AppState>, forces: Forces) -> Res<()> {
    let (w, _) = current(&st).await?;
    w.request(protocol::cmd_set_forces(&forces)).await.map(|_| ())
}

/// Applies a whole preset and returns what the wheel reports back.
#[tauri::command]
async fn apply_settings(st: State<'_, AppState>, settings: Settings) -> Res<Settings> {
    let (w, mode) = current(&st).await?;
    w.request(protocol::cmd_set_angle(settings.angle)).await?;
    w.request(protocol::cmd_set_ffb(mode, settings.ffb, settings.reverse)).await?;
    w.request(protocol::cmd_set_forces(&settings.forces)).await?;
    read_settings_from(&w, mode).await
}

/// pedal: 0 = throttle, 1 = brake, 2 = clutch
#[tauri::command]
async fn set_curve(st: State<'_, AppState>, pedal: u8, curve: Curve) -> Res<()> {
    if pedal > 2 {
        return Err("invalid pedal".into());
    }
    let (w, mode) = current(&st).await?;
    w.request(protocol::cmd_write_curve(mode, 3 + pedal, &curve)).await.map(|_| ())
}

#[tauri::command]
async fn test_mode(st: State<'_, AppState>, on: bool) -> Res<()> {
    let (w, _) = current(&st).await?;
    w.set_test_mode(on).await
}

fn sim_slot(st: &AppState) -> std::sync::MutexGuard<'_, Option<ffb::Sim>> {
    st.sim.lock().unwrap_or_else(|e| e.into_inner())
}

/// Starts the USB force feedback simulation with the given effects on.
#[tauri::command(async)]
fn sim_start(st: State<'_, AppState>, effects: Vec<ffb::Fx>, strength: u8) -> Res<()> {
    let mut slot = sim_slot(&st);
    *slot = None; // release a previous run before opening the device again
    *slot = Some(ffb::Sim::start(&effects, strength)?);
    Ok(())
}

/// Intensity of the simulated effects, 0..100.
#[tauri::command(async)]
fn sim_strength(st: State<'_, AppState>, strength: u8) -> Res<()> {
    sim_slot(&st).as_mut().ok_or("Simulation is off")?.set_strength(strength)
}

#[tauri::command(async)]
fn sim_effect(st: State<'_, AppState>, effect: ffb::Fx, on: bool) -> Res<()> {
    sim_slot(&st).as_mut().ok_or("Simulation is off")?.set(effect, on)
}

/// dir > 0 pushes right, dir < 0 pushes left.
#[tauri::command(async)]
fn sim_kick(st: State<'_, AppState>, dir: i8) -> Res<()> {
    sim_slot(&st).as_mut().ok_or("Simulation is off")?.kick(dir)
}

#[tauri::command(async)]
fn sim_stop(st: State<'_, AppState>) -> Res<()> {
    *sim_slot(&st) = None; // Drop stops every effect and frees its slot
    Ok(())
}

#[tauri::command]
async fn factory_reset(st: State<'_, AppState>) -> Res<WheelInfo> {
    let (w, mode) = current(&st).await?;
    w.request(protocol::cmd_factory_reset(mode)).await?;
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
    read_info(&w).await.map(|(i, _)| i)
}

#[tauri::command]
async fn load_presets(app: AppHandle) -> Res<presets::PresetList> {
    let cache = app
        .path()
        .app_cache_dir()
        .map_err(|e| e.to_string())?
        .join("presets.json");
    Ok(presets::load(cache).await)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            scan,
            connect,
            disconnect,
            read_settings,
            set_angle,
            set_ffb,
            set_forces,
            apply_settings,
            set_curve,
            test_mode,
            factory_reset,
            load_presets,
            sim_start,
            sim_effect,
            sim_kick,
            sim_strength,
            sim_stop
        ])
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                // Leave test mode and drop the link cleanly; otherwise BlueZ/Windows may keep the
                // wheel connected (and streaming telemetry) after the app is gone.
                let st = app.state::<AppState>();
                *sim_slot(&st) = None; // leave no simulated force running on the wheel
                tauri::async_runtime::block_on(async {
                    let conn = st.conn.lock().await.take();
                    if let Some(c) = conn {
                        let _ = tokio::time::timeout(std::time::Duration::from_secs(4), c.wheel.disconnect()).await;
                    }
                });
            }
        });
}
