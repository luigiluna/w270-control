//! Force feedback simulation over USB (HID PID), so the settings can be felt without a game.
//!
//! The spring/damper/friction/inertia values set over BLE are gains for the effects a game sends;
//! with no game running there is nothing for them to scale. This module plays the game's part:
//! it opens the wheel's joystick interface and creates standard PID effects at an adjustable
//! intensity (like a game's own FFB strength), and the wheel's settings then scale them.
//!
//! Report layouts come from the interface 0 descriptor (docs/descriptors/if0_raw.bin).

use std::time::Duration;

use hidapi::{HidApi, HidDevice};
use serde::Deserialize;

use crate::ble::Res;

/// Lite Star vendor ID (the W270 is 11ff:2360).
const VID: u16 = 0x11ff;

/// Returned when no wheel is on USB; the UI shows a translated message for it.
pub const NOT_FOUND: &str = "usb-not-found";

// Report IDs (output reports unless noted)
const R_SET_EFFECT: u8 = 1;
const R_SET_CONDITION: u8 = 3;
const R_SET_PERIODIC: u8 = 4;
const R_SET_CONSTANT: u8 = 5;
const R_EFFECT_OP: u8 = 10;
const R_BLOCK_FREE: u8 = 11;
const R_DEVICE_CONTROL: u8 = 12;
const R_DEVICE_GAIN: u8 = 13;
const F_CREATE_EFFECT: u8 = 5; // feature
const F_BLOCK_LOAD: u8 = 6; // feature

// Effect types, in the descriptor's order
const T_CONSTANT: u8 = 1;
const T_SINE: u8 = 4;
const T_SPRING: u8 = 8;
const T_DAMPER: u8 = 9;
const T_INERTIA: u8 = 10;
const T_FRICTION: u8 = 11;

const OP_START: u8 = 1;
const OP_STOP: u8 = 3;
const DC_ENABLE_ACTUATORS: u8 = 1;
const DC_STOP_ALL: u8 = 3;
const DC_RESET: u8 = 4;

const INFINITE: u16 = 0xffff;
/// PID direction 0..255 for a full turn: 64 = 90°, the X axis (the only axis with a motor).
const DIR_X: u8 = 64;
const KICK_MS: u16 = 400;
// Full-scale amounts (of 10000), multiplied by the simulation's intensity
const CONDITION: i32 = 10000;
const KICK_FORCE: i32 = 7000;
const VIBRATION: i32 = 3500;
const VIBRATION_PERIOD_MS: u32 = 60;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Fx {
    Spring,
    Damper,
    Friction,
    Inertia,
    Vibration,
}

const ALL: [Fx; 5] = [Fx::Spring, Fx::Damper, Fx::Friction, Fx::Inertia, Fx::Vibration];

pub struct Sim {
    dev: HidDevice,
    /// Effect block index per entry of ALL
    blocks: [u8; 5],
    kick: u8,
    /// Used only if the wheel doesn't answer the Block Load request
    next_block: u8,
    /// 0..100: how hard the simulated "game" asks, before the wheel's own settings apply
    strength: u8,
}

/// `full` scaled by `pct` percent
fn scaled(full: i32, pct: u8) -> i32 {
    full * i32::from(pct.min(100)) / 100
}

fn io<E: std::fmt::Display>(e: E) -> String {
    format!("USB: {e}")
}

impl Sim {
    /// Opens the wheel on USB, creates every effect and starts the `enabled` ones.
    pub fn start(enabled: &[Fx], strength: u8) -> Res<Sim> {
        let api = HidApi::new().map_err(io)?;
        // The joystick top-level collection holds the PID reports (interface 1 is keyboard/mouse).
        let info = api
            .device_list()
            .find(|d| d.vendor_id() == VID && d.usage_page() == 0x01 && d.usage() == 0x04)
            .or_else(|| api.device_list().find(|d| d.vendor_id() == VID && d.interface_number() == 0))
            .ok_or_else(|| NOT_FOUND.to_string())?;
        let dev = info.open_device(&api).map_err(io)?;
        let mut sim = Sim { dev, blocks: [0; 5], kick: 0, next_block: 0, strength: strength.min(100) };

        sim.write(&[R_DEVICE_CONTROL, DC_RESET])?;
        std::thread::sleep(Duration::from_millis(30));
        sim.write(&[R_DEVICE_CONTROL, DC_ENABLE_ACTUATORS])?;
        sim.write(&[R_DEVICE_GAIN, 255])?;

        for (i, fx) in ALL.iter().enumerate() {
            let ty = match fx {
                Fx::Spring => T_SPRING,
                Fx::Damper => T_DAMPER,
                Fx::Friction => T_FRICTION,
                Fx::Inertia => T_INERTIA,
                Fx::Vibration => T_SINE,
            };
            let b = sim.create(ty)?;
            sim.blocks[i] = b;
            sim.set_params(*fx, b)?;
            sim.set_effect(b, ty, INFINITE)?;
        }
        sim.kick = sim.create(T_CONSTANT)?;
        sim.set_constant(sim.kick, 0)?;
        sim.set_effect(sim.kick, T_CONSTANT, KICK_MS)?;

        for fx in enabled {
            sim.set(*fx, true)?;
        }
        Ok(sim)
    }

    /// Changes the intensity live: running effects pick up the new parameters right away.
    pub fn set_strength(&mut self, pct: u8) -> Res<()> {
        self.strength = pct.min(100);
        for (fx, b) in ALL.iter().zip(self.blocks) {
            self.set_params(*fx, b)?;
        }
        Ok(())
    }

    fn set_params(&self, fx: Fx, block: u8) -> Res<()> {
        if fx == Fx::Vibration {
            self.set_periodic(block, scaled(VIBRATION, self.strength) as u16, VIBRATION_PERIOD_MS)
        } else {
            self.set_condition(block, scaled(CONDITION, self.strength) as i16)
        }
    }

    pub fn set(&mut self, fx: Fx, on: bool) -> Res<()> {
        let i = ALL.iter().position(|f| *f == fx).unwrap_or(0);
        self.write(&[R_EFFECT_OP, self.blocks[i], if on { OP_START } else { OP_STOP }, 1])
    }

    /// A short constant push: dir > 0 to the right, dir < 0 to the left.
    /// Follows the PID/DirectInput convention (positive magnitude at 90° pushes left).
    pub fn kick(&mut self, dir: i8) -> Res<()> {
        let force = scaled(KICK_FORCE, self.strength) as i16;
        let mag = if dir > 0 { -force } else { force };
        self.set_constant(self.kick, mag)?;
        self.write(&[R_EFFECT_OP, self.kick, OP_START, 1])
    }

    fn write(&self, r: &[u8]) -> Res<()> {
        self.dev.write(r).map(|_| ()).map_err(io)
    }

    /// Create New Effect + Block Load: the wheel picks the effect block index.
    fn create(&mut self, ty: u8) -> Res<u8> {
        self.dev.send_feature_report(&[F_CREATE_EFFECT, ty, 0, 0]).map_err(io)?;
        let mut b = [0u8; 16];
        b[0] = F_BLOCK_LOAD;
        match self.dev.get_feature_report(&mut b) {
            Ok(n) if n >= 3 && b[0] == F_BLOCK_LOAD => {
                if b[2] == 1 && (1..=14).contains(&b[1]) {
                    Ok(b[1])
                } else {
                    Err("The wheel has no free force feedback slots. Close any game using it and try again.".into())
                }
            }
            // No Block Load answer: assume the wheel hands out indices in order (as PID firmwares do).
            _ => {
                self.next_block += 1;
                Ok(self.next_block)
            }
        }
    }

    fn set_effect(&self, block: u8, ty: u8, duration_ms: u16) -> Res<()> {
        let mut r = [0u8; 18];
        r[0] = R_SET_EFFECT;
        r[1] = block;
        r[2] = ty;
        r[3..5].copy_from_slice(&duration_ms.to_le_bytes());
        // 5..9: trigger repeat interval and sample period = 0
        r[9] = 255; // gain
        r[10] = 0xff; // no trigger button
        r[11] = 0b101; // X axis enabled, direction enabled
        r[12] = DIR_X;
        self.write(&r)
    }

    /// Centered, no dead band, coefficient and saturation both `amount` (0..10000).
    /// The wheel's own setting for the effect then scales what is felt.
    fn set_condition(&self, block: u8, amount: i16) -> Res<()> {
        let mut r = vec![R_SET_CONDITION, block, 0];
        for v in [0i16, amount, amount] {
            r.extend_from_slice(&v.to_le_bytes()); // center, positive and negative coefficient
        }
        for v in [amount as u16, amount as u16, 0] {
            r.extend_from_slice(&v.to_le_bytes()); // positive and negative saturation, dead band
        }
        self.write(&r)
    }

    fn set_periodic(&self, block: u8, magnitude: u16, period_ms: u32) -> Res<()> {
        let mut r = vec![R_SET_PERIODIC, block];
        r.extend_from_slice(&magnitude.to_le_bytes());
        r.extend_from_slice(&0i16.to_le_bytes()); // offset
        r.extend_from_slice(&0u16.to_le_bytes()); // phase
        r.extend_from_slice(&period_ms.to_le_bytes());
        self.write(&r)
    }

    fn set_constant(&self, block: u8, magnitude: i16) -> Res<()> {
        let mut r = vec![R_SET_CONSTANT, block];
        r.extend_from_slice(&magnitude.to_le_bytes());
        self.write(&r)
    }
}

impl Drop for Sim {
    /// Leaves the wheel free: every effect stopped and its slot released.
    fn drop(&mut self) {
        let _ = self.write(&[R_DEVICE_CONTROL, DC_STOP_ALL]);
        for b in self.blocks.into_iter().chain([self.kick]).filter(|b| *b != 0) {
            let _ = self.write(&[R_BLOCK_FREE, b]);
        }
    }
}