//! PCYES W270 / Lite Star "FFB WHEEL" BLE protocol.
//! See docs/ble-protocol.md (repository root) for the full reverse-engineering notes.

use serde::{Deserialize, Serialize};
use uuid::{uuid, Uuid};

pub const SERVICE: Uuid = uuid!("0000ffe0-0000-1000-8000-00805f9b34fb");
pub const CHAR_WRITE: Uuid = uuid!("0000ffe1-0000-1000-8000-00805f9b34fb");
pub const CHAR_NOTIFY: Uuid = uuid!("0000ffe2-0000-1000-8000-00805f9b34fb");
pub const NAME_PREFIX: &str = "FFB WHEEL";

pub const ANGLE_MIN: u16 = 90;
pub const ANGLE_MAX: u16 = 1080;

/// Reply opcode for a command: the command byte with bit 7 set.
pub fn reply_of(cmd: u8) -> u8 {
    cmd | 0x80
}

/// Bytes a reply must start with to be accepted as the answer to `cmd`.
///
/// Besides the opcode, profile reads echo `<mode> <block>` (`51 01 02` -> `D1 01 02 ...`, seen on
/// real hardware), so a late reply for block 3 can't be taken as block 4.
/// `53 xx` settings probably echo the sub-command too (`D3 xx`, the official app reads `data[1]`
/// that way for remaps), but that was never captured on hardware, so we only match the opcode there
/// (the behaviour verified on a real W270). Tighten once a `D3` reply has been logged.
pub fn reply_prefix(cmd: &[u8]) -> Vec<u8> {
    let Some(&op) = cmd.first() else { return Vec::new() };
    let mut p = vec![reply_of(op)];
    if op == 0x51 {
        p.extend(cmd.get(1..3).unwrap_or_default());
    }
    p
}

// ---------- commands ----------

pub fn cmd_read_state() -> Vec<u8> {
    vec![0x50, 0x01]
}

pub fn cmd_read_profile(mode: u8, block: u8) -> Vec<u8> {
    vec![0x51, mode, block]
}

pub fn cmd_set_angle(angle: u16) -> Vec<u8> {
    let a = angle.clamp(ANGLE_MIN, ANGLE_MAX);
    vec![0x53, 0x04, 0x01, 0x01, (a & 0xff) as u8, (a >> 8) as u8]
}

pub fn cmd_set_ffb(mode: u8, strength: u8, reverse: bool) -> Vec<u8> {
    vec![0x53, 0x03, mode, strength.min(100), reverse as u8]
}

pub fn cmd_set_forces(f: &Forces) -> Vec<u8> {
    vec![
        0x53,
        0x09,
        0x01,
        f.spring.min(100),
        f.damper.min(100),
        f.friction.min(100),
        f.inertia.min(100),
    ]
}

pub fn cmd_test_mode(on: bool) -> Vec<u8> {
    vec![0x54, if on { 1 } else { 2 }]
}

pub fn cmd_factory_reset(mode: u8) -> Vec<u8> {
    vec![0x53, 0x08, mode]
}

pub fn cmd_write_curve(mode: u8, block: u8, curve: &Curve) -> Vec<u8> {
    let mut v = vec![0u8; 20];
    v[0] = 0x52;
    v[1] = mode;
    v[2] = block;
    for (i, p) in curve.iter().enumerate() {
        let o = 3 + i * 4;
        v[o..o + 2].copy_from_slice(&p[0].to_le_bytes());
        v[o + 2..o + 4].copy_from_slice(&p[1].to_le_bytes());
    }
    v
}

// ---------- data ----------

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Forces {
    pub spring: u8,
    pub damper: u8,
    pub friction: u8,
    pub inertia: u8,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Settings {
    pub angle: u16,
    pub ffb: u8,
    pub reverse: bool,
    #[serde(flatten)]
    pub forces: Forces,
}

#[derive(Serialize, Clone, Copy, Debug, Default)]
pub struct DeviceState {
    pub mode: u8,
    pub firmware: u16,
    pub pedals: u8,
    pub shifter: u8,
    pub angle_mode: u8,
}

/// 4 points of (input 0..4095, output 0..65535)
pub type Curve = [[u16; 2]; 4];

#[derive(Serialize, Clone, Debug, Default)]
pub struct Telemetry {
    /// Buttons 0..17 from the wheel rim, plus 23..26
    pub buttons: Vec<u8>,
    /// Coarse wheel position (0..255)
    pub angle: u8,
    pub throttle: u8,
    pub brake: u8,
    pub clutch: u8,
    /// 0 = neutral, 1..6 = gear, -1 = reverse
    pub gear: i8,
}

fn u16le(b: &[u8], o: usize) -> Option<u16> {
    Some(u16::from_le_bytes([*b.get(o)?, *b.get(o + 1)?]))
}

pub fn parse_state(r: &[u8]) -> Option<DeviceState> {
    if r.len() < 8 || r[0] != 0xD0 {
        return None;
    }
    Some(DeviceState {
        mode: r[2],
        firmware: u16le(r, 3)?,
        pedals: r[5],
        shifter: r[6],
        angle_mode: r[7],
    })
}

pub fn parse_settings(r: &[u8]) -> Option<Settings> {
    if r.len() < 13 || r[0] != 0xD1 || r[2] != 2 {
        return None;
    }
    Some(Settings {
        angle: u16le(r, 5)?,
        ffb: r[7],
        forces: Forces {
            spring: r[8],
            damper: r[9],
            friction: r[10],
            inertia: r[11],
        },
        reverse: r[12] == 1,
    })
}

pub fn parse_curve(r: &[u8]) -> Option<Curve> {
    if r.len() < 19 || r[0] != 0xD1 || !(3..=5).contains(&r[2]) {
        return None;
    }
    let mut c = [[0u16; 2]; 4];
    for (i, p) in c.iter_mut().enumerate() {
        let o = 3 + i * 4;
        *p = [u16le(r, o)?, u16le(r, o + 2)?];
    }
    Some(c)
}

pub fn is_telemetry(r: &[u8]) -> bool {
    r.len() >= 14 && r[0] == 0xD4 && r[1] == 0x03
}

pub fn parse_telemetry(r: &[u8]) -> Option<Telemetry> {
    if !is_telemetry(r) {
        return None;
    }
    let mut buttons = Vec::new();
    for bit in 0..8 {
        if r[2] >> bit & 1 == 1 {
            buttons.push(bit);
        }
        if r[3] >> bit & 1 == 1 {
            buttons.push(8 + bit);
        }
    }
    for bit in 0..2 {
        if r[4] >> bit & 1 == 1 {
            buttons.push(16 + bit);
        }
    }
    for (bit, code) in [25u8, 26, 23, 24].iter().enumerate() {
        if r[12] >> bit & 1 == 1 {
            buttons.push(*code);
        }
    }
    buttons.sort_unstable();
    let gear = match r[13] {
        1..=6 => r[13] as i8,
        255 => -1,
        _ => 0,
    };
    Some(Telemetry {
        buttons,
        angle: r[6],
        throttle: r[8],
        brake: r[9],
        clutch: r[10],
        gear,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // Captured from a real W270 (firmware 0x48) on 2026-11-21
    const STATE: [u8; 20] = [
        0xd0, 0x01, 0x01, 0x48, 0x00, 0x02, 0x1a, 0x14, 0x53, 0x04, 0x01, 0x01, 0x84, 0x03, 0x02,
        0x01, 0x84, 0x03, 0x00, 0x00,
    ];
    const BLOCK2: [u8; 20] = [
        0xd1, 0x01, 0x02, 0x22, 0x23, 0x38, 0x04, 0x64, 0x50, 0x50, 0x50, 0x50, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00,
    ];
    const BLOCK3: [u8; 20] = [
        0xd1, 0x01, 0x03, 0x00, 0x00, 0x00, 0x00, 0x55, 0x05, 0x55, 0x55, 0xaa, 0x0a, 0xaa, 0xaa,
        0xff, 0x0f, 0xff, 0xff, 0x00,
    ];

    #[test]
    fn state() {
        let s = parse_state(&STATE).unwrap();
        assert_eq!(s.mode, 1);
        assert_eq!(s.firmware, 0x48);
    }

    #[test]
    fn settings() {
        let s = parse_settings(&BLOCK2).unwrap();
        assert_eq!(s.angle, 1080);
        assert_eq!(s.ffb, 100);
        assert_eq!(s.forces.spring, 80);
        assert!(!s.reverse);
    }

    #[test]
    fn curve_roundtrip() {
        let c = parse_curve(&BLOCK3).unwrap();
        assert_eq!(c[3], [4095, 65535]);
        let w = cmd_write_curve(1, 3, &c);
        assert_eq!(&w[3..19], &BLOCK3[3..19]);
        assert_eq!(&w[..3], &[0x52, 1, 3]);
    }

    #[test]
    fn commands() {
        assert_eq!(cmd_set_angle(900), vec![0x53, 4, 1, 1, 0x84, 0x03]);
        assert_eq!(cmd_set_angle(5000), vec![0x53, 4, 1, 1, 0x38, 0x04]);
        assert_eq!(cmd_set_ffb(1, 100, false), vec![0x53, 3, 1, 100, 0]);
        assert_eq!(reply_of(0x53), 0xD3);
    }

    #[test]
    fn reply_matching() {
        assert_eq!(reply_prefix(&cmd_read_profile(1, 2)), vec![0xD1, 1, 2]);
        assert!(BLOCK2.starts_with(&reply_prefix(&cmd_read_profile(1, 2))));
        assert!(!BLOCK3.starts_with(&reply_prefix(&cmd_read_profile(1, 4))));
        assert_eq!(reply_prefix(&cmd_set_angle(900)), vec![0xD3]);
        assert_eq!(reply_prefix(&cmd_read_state()), vec![0xD0]);
        assert!(STATE.starts_with(&reply_prefix(&cmd_read_state())));
        assert_eq!(reply_prefix(&cmd_test_mode(false)), vec![0xD4]);
        assert!(reply_prefix(&[]).is_empty());
    }

    #[test]
    fn telemetry() {
        let mut t = [0u8; 20];
        t[0] = 0xD4;
        t[1] = 3;
        t[2] = 0b0000_0101;
        t[8] = 200;
        t[13] = 255;
        let p = parse_telemetry(&t).unwrap();
        assert_eq!(p.buttons, vec![0, 2]);
        assert_eq!(p.throttle, 200);
        assert_eq!(p.gear, -1);
    }
}
