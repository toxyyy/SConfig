use crate::files::Contents;
use serde::Serialize;
#[derive(Serialize)]
pub struct Setting {
    pub label: String,
    pub value: String,
    pub group: String,
}
fn number(value: &str, whole: bool) -> String {
    let Ok(value) = value.parse::<f64>() else {
        return value.into();
    };
    if !value.is_finite() {
        return String::new();
    }
    if whole {
        return format!("{value:.0}");
    }
    let value = format!("{value:.6}");
    value
        .trim_end_matches('0')
        .trim_end_matches('.')
        .to_string()
}
/// options.txt stores some values differently from what the game's menus show.
fn minecraft_value(key: &str, value: String) -> String {
    let parsed = value.parse::<f64>().ok();
    match (key, parsed) {
        // -1..1 stands for 30..110 degrees.
        ("fov", Some(v)) if (-1.0..=1.0).contains(&v) => format!("{:.0}", 70.0 + 40.0 * v),
        // The slider shows 0..1 as 0%..200%.
        ("mousesensitivity", Some(v)) if (0.0..=1.0).contains(&v) => {
            format!("{:.0}%", v * 200.0)
        }
        ("maxfps", Some(v)) if v >= 260.0 => "Unlimited".into(),
        ("guiscale", Some(v)) if v == 0.0 => "Auto".into(),
        _ => value,
    }
}
// A visual-quality estimate, not a game's named preset. Only recognized
// quality controls contribute. Resolution, FPS and input settings do not.
fn estimated_quality(pairs: &[(String, String)]) -> Option<&'static str> {
    let mut scores = std::collections::HashMap::new();
    for (key, value) in pairs {
        let maximum = match key.as_str() {
            "graphicsquality" | "graphicsqualitylevel" => 6.0,
            "texture"
            | "texturequality"
            | "graphicssettingstexturequalitypreset"
            | "shadowquality"
            | "graphicssettingsshadowqualitypreset"
            | "reflectionquality"
            | "qualitylevel"
            | "graphicsqualitypreset" => 3.0,
            "shadow" | "lod" | "lodquality" => 4.0,
            "shading" | "shadingquality" | "reflection" => 2.0,
            "graphicsparallax" => 2.0,
            "graphicsmode" => 2.0,
            _ => continue,
        };
        let value = value.to_ascii_lowercase();
        let score = match value.as_str() {
            "off" | "disabled" | "verylow" | "very low" => Some(0.0),
            "low" | "fast" => Some(0.15),
            "medium" | "normal" => Some(0.5),
            "high" | "fancy" => Some(0.8),
            "veryhigh" | "very high" | "ultra" | "fabulous" => Some(1.0),
            _ => value
                .parse::<f64>()
                .ok()
                .filter(|v| v.is_finite() && *v >= 0.0 && *v <= maximum)
                .map(|v| v / maximum),
        };
        if let Some(score) = score {
            scores.insert(key, score);
        }
    }
    if scores.is_empty() {
        return None;
    }
    let mean = scores.values().sum::<f64>() / scores.len() as f64;
    Some(if mean < 0.34 {
        "Low (estimated)"
    } else if mean < 0.67 {
        "Medium (estimated)"
    } else {
        "High (estimated)"
    })
}
pub fn summarize(data: &Contents) -> Vec<Setting> {
    let mut pairs = vec![];
    for bytes in data.iter().flatten() {
        if bytes.len() > 1024 * 1024 {
            continue;
        }
        let Ok(text) = std::str::from_utf8(bytes) else {
            continue;
        };
        for line in text.lines() {
            let mut line = line.trim().trim_matches(',');
            if line.starts_with(['#', ';', '[']) {
                continue;
            }
            // KovaaK's writes `"EFloatSettingId::XSens": 40`.
            if let Some((_, rest)) = line.split_once("SettingId::") {
                line = rest;
            }
            let Some((key, value)) = line
                .split_once('=')
                .or_else(|| line.split_once(':'))
                .or_else(|| line.split_once(char::is_whitespace))
            else {
                continue;
            };
            let key = key
                .trim()
                .trim_matches('"')
                .to_ascii_lowercase()
                .replace(['_', ' ', '.'], "");
            let value = value.trim().trim_matches(['"', ',']);
            if value.is_empty()
                || value.len() > 50
                || !value
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || " .-%_/".contains(c))
            {
                continue;
            }
            pairs.push((key, value.to_owned()));
        }
    }
    let minecraft = pairs.iter().any(|(key, _)| key == "renderdistance")
        && pairs.iter().any(|(key, _)| key == "mousesensitivity");
    let advanced = pairs
        .iter()
        .any(|(k, v)| k == "adsmouseusespecific" && matches!(v.as_str(), "1" | "True" | "true"));
    let mut out = vec![];
    for (key, value) in &pairs {
        let mut group = "general";
        let label = match key.as_str() {
            "vsync" | "graphicsvsync" | "fullscreen" | "fullscreenmode" | "windowmode"
            | "graphicsscreenmode" => continue,
            "mouseyawsensitivity" => "Horizontal sensitivity",
            "mousepitchsensitivity" => "Vertical sensitivity",
            "mousesensitivity" | "sensitivity" | "inputsensitivity" | "xsens" => "Sensitivity",
            "ysens" => "Vertical sensitivity",
            "zoomsensitivityratio" => "Scoped sensitivity",
            "mouseadssensitivitymultiplier" => "ADS sensitivity",
            "dpi" => "DPI",
            "mousesensitivitymultiplierunit" => "Sensitivity multiplier",
            "inputadssensitivity" => "ADS sensitivity",
            "adsmousesensitivityglobal" | "aimdownsightsmouse" => {
                if advanced {
                    group = "ads"
                };
                "ADS sensitivity"
            }
            "fov" if minecraft => "Field of view",
            "guiscale" if minecraft => "GUI scale",
            "graphicsfov" | "fov" | "defaultfov" | "fieldofview" => "Field of view",
            "frameratelimit" | "fpslimit" | "maxfps" | "framelimit" | "globalmaxfps" => "FPS limit",
            "refresh" | "refreshrate" => "Refresh rate",
            "overallqualitylevelname"
            | "graphicsquality"
            | "graphicsqualitylevel"
            | "graphicsqualitypreset"
            | "qualitylevel" => "Overall quality",
            "renderdistance" => {
                if !minecraft {
                    group = "graphics";
                }
                "Render distance"
            }
            "graphicsmode" => {
                group = "graphics";
                "Graphics mode"
            }
            "graphicsdrawdistance" => {
                group = "graphics";
                "Draw distance"
            }
            "graphicsrenderscale" => {
                group = "graphics";
                "Render scale"
            }
            "graphicsdlss" => {
                group = "graphics";
                "DLSS level"
            }
            "graphicsaf" | "texturefiltering" => {
                group = "graphics";
                "Texture filtering"
            }
            "graphicsparallax" => {
                group = "graphics";
                "Parallax"
            }
            "texture" | "texturequality" | "graphicssettingstexturequalitypreset" => {
                group = "graphics";
                "Texture quality"
            }
            "shadow" | "shadowquality" | "graphicssettingsshadowqualitypreset" => {
                group = "graphics";
                "Shadow quality"
            }
            "shading" | "shadingquality" => {
                group = "graphics";
                "Shading quality"
            }
            "reflection" | "reflectionquality" => {
                group = "graphics";
                "Reflections"
            }
            "lod" | "lodquality" | "meshlodbias" => {
                group = "graphics";
                "Level of detail"
            }
            "grassquality" => {
                group = "graphics";
                "Grass quality"
            }
            "meshquality" => {
                group = "graphics";
                "Mesh quality"
            }
            "decorquality" => {
                group = "graphics";
                "Decor quality"
            }
            "particlesquality" => {
                group = "graphics";
                "Particle quality"
            }
            "adsmousesensitivity1x" if advanced => {
                group = "ads";
                "1x"
            }
            "adsmousesensitivity1xhalf" if advanced => {
                group = "ads";
                "1.5x"
            }
            "adsmousesensitivity2x" if advanced => {
                group = "ads";
                "2x"
            }
            "adsmousesensitivity2xhalf" if advanced => {
                group = "ads";
                "2.5x"
            }
            "adsmousesensitivity3x" if advanced => {
                group = "ads";
                "3x"
            }
            "adsmousesensitivity3xhalf" if advanced => {
                group = "ads";
                "3.5x"
            }
            "adsmousesensitivity4x" if advanced => {
                group = "ads";
                "4x"
            }
            "adsmousesensitivity5x" if advanced => {
                group = "ads";
                "5x"
            }
            "adsmousesensitivity8x" if advanced => {
                group = "ads";
                "8x"
            }
            "adsmousesensitivity12x" if advanced => {
                group = "ads";
                "12x"
            }
            "adsmousemultiplierunit" if advanced => {
                group = "ads";
                "ADS multiplier"
            }
            _ => continue,
        };
        if out
            .iter()
            .any(|s: &Setting| s.label == label && s.group == group)
        {
            continue;
        }
        let whole = matches!(
            label,
            "Field of view" | "Refresh rate" | "FPS limit"
        );
        let mut value = number(value, whole);
        if minecraft {
            value = minecraft_value(key, value);
        }
        if label == "FPS limit" && value == "0" {
            value = "Unlimited".into()
        }
        out.push(Setting {
            label: label.into(),
            value,
            group: group.into(),
        });
    }
    // KovaaK's sensitivity means nothing without its scale, such as cm/360.
    let scale = pairs.iter().find(|(k, _)| k == "sensscalestring");
    if let Some((_, scale)) = scale {
        let horizontal = out
            .iter()
            .find(|s| s.label == "Sensitivity")
            .map(|s| s.value.clone());
        out.retain(|s| {
            s.label != "Vertical sensitivity" || Some(&s.value) != horizontal.as_ref()
        });
        for s in out.iter_mut() {
            if s.label.ends_with("ensitivity") {
                s.value = format!("{} {scale}", s.value);
            }
        }
    }
    if let Some(estimate) = estimated_quality(&pairs) {
        if let Some(quality) = out.iter_mut().find(|s| s.label == "Overall quality") {
            quality.value = estimate.into();
        } else {
            out.push(Setting {
                label: "Overall quality".into(),
                value: estimate.into(),
                group: "general".into(),
            });
        }
    } else if let Some(quality) = out.iter_mut().find(|s| s.label == "Overall quality") {
        if quality.value.eq_ignore_ascii_case("custom") || quality.value.parse::<f64>().is_ok() {
            quality.value = "Unknown".into();
        }
    }
    // Sensitivity is what people compare, so it leads and is never left out.
    let is_sensitivity = |s: &Setting| s.label.to_ascii_lowercase().contains("sensitivity");
    if !pairs.is_empty() && !out.iter().any(|s| s.group == "general" && is_sensitivity(s)) {
        out.push(Setting {
            label: "Sensitivity".into(),
            value: "Not in these files".into(),
            group: "general".into(),
        });
    }
    out.sort_by_key(|s| !is_sensitivity(s));
    out
}
