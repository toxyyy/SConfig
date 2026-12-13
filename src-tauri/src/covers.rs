//! Cover art search for the cover picker. Only the typed name is sent, and only
//! when the user asks. Twitch box art covers most online games; Steam covers its
//! own store. Neither needs an account or a key.
use crate::updater::curl;
use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};

#[derive(Serialize)]
pub struct Found {
    pub title: String,
    pub source: &'static str,
    pub image: String,
}
#[derive(Deserialize)]
struct Store {
    #[serde(default)]
    items: Vec<Item>,
}
#[derive(Deserialize)]
struct Item {
    name: String,
    id: u32,
}

fn encode(text: &str) -> String {
    text.bytes()
        .map(|b| match b {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// A missing cover answers with a redirect or an error, so neither is followed.
fn image(url: &str) -> Option<String> {
    let bytes = curl(&[
        "--max-redirs",
        "0",
        "--max-time",
        "20",
        "--max-filesize",
        "4194304",
        url,
    ])
    .ok()?;
    let kind = if bytes.starts_with(b"\x89PNG") {
        "png"
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        "jpeg"
    } else {
        return None;
    };
    Some(format!("data:image/{kind};base64,{}", STANDARD.encode(bytes)))
}

/// Twitch matches names by exact case, so also try them capitalised.
pub(crate) fn spellings(name: &str) -> Vec<String> {
    let titled = name
        .split_whitespace()
        .enumerate()
        .map(|(i, word)| {
            let lower = word.to_lowercase();
            if i > 0 && ["of", "the", "and", "a", "in"].contains(&lower.as_str()) {
                return lower;
            }
            let mut letters = lower.chars();
            letters
                .next()
                .map(|first| first.to_uppercase().chain(letters).collect())
                .unwrap_or_default()
        })
        .collect::<Vec<String>>()
        .join(" ");
    let mut all = vec![name.to_string()];
    if titled != name {
        all.push(titled);
    }
    all
}

pub fn search(query: &str) -> anyhow::Result<Vec<Found>> {
    let name = query.replace(['®', '™', '©'], "");
    let name = name.trim();
    anyhow::ensure!(
        !name.is_empty() && name.len() <= 120,
        "Type the name of a game."
    );
    let term = encode(name);
    let store = curl(&[
        "--max-time",
        "20",
        &format!("https://store.steampowered.com/api/storesearch/?term={term}&l=english&cc=us"),
    ]);
    let boxart = spellings(name).into_iter().find_map(|title| {
        let url = format!(
            "https://static-cdn.jtvnw.net/ttv-boxart/{}-600x800.jpg",
            encode(&title)
        );
        image(&url).map(|image| Found {
            title,
            source: "Twitch",
            image,
        })
    });
    let mut wanted = vec![];
    if let Ok(bytes) = &store {
        let found: Store = serde_json::from_slice(bytes).unwrap_or(Store { items: vec![] });
        wanted.extend(found.items.into_iter().take(11).map(|i| {
            (
                i.name,
                "Steam",
                format!(
                    "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{}/library_600x900.jpg",
                    i.id
                ),
            )
        }));
    }
    let mut results: Vec<Found> = std::thread::scope(|scope| {
        let jobs: Vec<_> = wanted
            .into_iter()
            .map(|(title, source, url)| {
                scope.spawn(move || {
                    image(&url).map(|image| Found {
                        title,
                        source,
                        image,
                    })
                })
            })
            .collect();
        jobs.into_iter()
            .filter_map(|j| j.join().ok().flatten())
            .collect()
    });
    // The exact match goes first.
    results.splice(0..0, boxart);
    // With no results, say whether the search itself failed.
    if results.is_empty() {
        store?;
    }
    Ok(results)
}
