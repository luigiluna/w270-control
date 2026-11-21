//! Official game presets. Order: vendor API (same endpoint as the official app) -> local cache ->
//! bundled snapshot (src/presets/bundled.json, captured 2026-11-21, with images in src/presets/img).

use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::protocol::{Forces, Settings};

const BUNDLED: &str = include_str!("../../src/presets/bundled.json");

const URL: &str = "https://api.e-pxn.com.cn/mobile/v1/keyboard/getKeyboard?pageNum=1&pageSize=200&status=1&type=1&driveType=20";

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Preset {
    pub id: String,
    pub name: String,
    pub image: Option<String>,
    pub settings: Settings,
}

#[derive(Serialize, Clone, Debug)]
pub struct PresetList {
    pub presets: Vec<Preset>,
    /// "online", "cache" or "bundled"
    pub source: String,
}

#[derive(Deserialize)]
struct Resp {
    status: i32,
    content: Content,
}
#[derive(Deserialize)]
struct Content {
    list: Vec<Item>,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Item {
    id: String,
    keyboard_name: Option<String>,
    english_keyboard_name: Option<String>,
    background_url: Option<String>,
    /// (sic) field name used by the API; tolerate it missing/null on single entries
    #[serde(default)]
    keboard_value: Option<String>,
}

/// Decodes the hex blob stored by the official app (DetailActivity.unpackContent).
pub fn decode_blob(hex: &str) -> Option<Settings> {
    // byte-index slicing below would panic on non-ASCII input coming from the network
    if !hex.is_ascii() {
        return None;
    }
    let b: Vec<u8> = (0..hex.len() / 2)
        .map(|i| u8::from_str_radix(&hex[2 * i..2 * i + 2], 16))
        .collect::<Result<_, _>>()
        .ok()?;
    let keymap_len = match *b.first()? {
        0 => 35,
        3 | 5 | 8 => 36,
        _ => return None,
    };
    let p = 1 + keymap_len;
    let s = b.get(p..p + 7)?;
    Some(Settings {
        angle: u16::from_le_bytes([s[0], s[1]]),
        ffb: s[2],
        forces: Forces { spring: s[3], damper: s[4], friction: s[5], inertia: s[6] },
        reverse: b.get(p + 7).copied() == Some(1),
    })
}

async fn fetch_online() -> Result<Vec<Preset>, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;
    let resp: Resp = client
        .get(URL)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .json()
        .await
        .map_err(|e| e.to_string())?;
    if resp.status != 200 {
        return Err(format!("API status {}", resp.status));
    }
    Ok(resp
        .content
        .list
        .into_iter()
        .filter_map(|it| {
            let settings = decode_blob(it.keboard_value.as_deref()?)?;
            if settings.angle == 0 {
                return None;
            }
            let name = it
                .english_keyboard_name
                .filter(|s| !s.trim().is_empty())
                .or(it.keyboard_name)
                .unwrap_or_else(|| "?".into());
            Some(Preset { id: it.id, name: name.trim().to_string(), image: it.background_url, settings })
        })
        .collect())
}

pub fn bundled() -> Vec<Preset> {
    serde_json::from_str(BUNDLED).unwrap_or_default()
}

/// Prefer the bundled (offline) image for presets we already know.
fn with_local_images(mut list: Vec<Preset>) -> Vec<Preset> {
    let local = bundled();
    for p in &mut list {
        if let Some(b) = local.iter().find(|b| b.id == p.id) {
            p.image = b.image.clone();
        }
    }
    list
}

pub async fn load(cache: PathBuf) -> PresetList {
    if let Ok(list) = fetch_online().await {
        if !list.is_empty() {
            let list = with_local_images(list);
            if let Some(dir) = cache.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            let _ = std::fs::write(&cache, serde_json::to_vec_pretty(&list).unwrap_or_default());
            return PresetList { presets: list, source: "online".into() };
        }
    }
    if let Some(list) = std::fs::read(&cache)
        .ok()
        .and_then(|d| serde_json::from_slice::<Vec<Preset>>(&d).ok())
        .filter(|l| !l.is_empty())
    {
        return PresetList { presets: list, source: "cache".into() };
    }
    PresetList { presets: bundled(), source: "bundled".into() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ets2_blob() {
        // "Euro Truck Simulator 2" as returned by the API (format 3)
        let hex = "03000102030405060708090A0B0C0D11102F0E0F2F1415161718191A1B1C1D1E1F202122238403641E505050000000";
        let s = decode_blob(hex).unwrap();
        assert_eq!(s.angle, 900);
        assert_eq!(s.ffb, 100);
        assert_eq!(s.forces, Forces { spring: 30, damper: 80, friction: 80, inertia: 80 });
        assert!(!s.reverse);
    }

    #[test]
    fn bad_blob() {
        assert!(decode_blob("03é0").is_none());
        assert!(decode_blob("").is_none());
        assert!(decode_blob("ff00").is_none());
    }

    #[test]
    fn bundled_ok() {
        let b = bundled();
        assert_eq!(b.len(), 15);
        assert!(b.iter().any(|p| p.name.starts_with("Euro Truck")));
    }
}
