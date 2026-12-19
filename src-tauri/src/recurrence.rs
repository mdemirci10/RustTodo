//! Yinelenen görevler için bir sonraki tarihi hesaplar.
//!
//! Kural biçimi: `aralık|birim|günler`
//! - birim: `day`, `week`, `month`, `year`
//! - günler: yalnızca `week` için, virgülle ayrılmış 1–7 (1 = Pazartesi)
//!
//! Örnekler: `1|day|` (günlük), `1|week|1,2,3,4,5` (hafta içi),
//! `1|week|` (haftalık), `2|week|1,3` (iki haftada bir Pzt ve Çar),
//! `1|month|` (aylık), `1|year|` (yıllık).

use chrono::{Datelike, Duration, Months, NaiveDate};

pub fn next_date(rule: &str, from: NaiveDate) -> Option<NaiveDate> {
    let mut parts = rule.split('|');
    let interval: u32 = parts.next()?.trim().parse::<u32>().ok()?.clamp(1, 999);
    let unit = parts.next()?.trim();
    let days: Vec<u32> = parts
        .next()
        .unwrap_or("")
        .split(',')
        .filter_map(|d| d.trim().parse::<u32>().ok())
        .filter(|d| (1..=7).contains(d))
        .collect();

    match unit {
        "day" => from.checked_add_signed(Duration::days(interval as i64)),
        "week" => {
            if days.is_empty() {
                return from.checked_add_signed(Duration::weeks(interval as i64));
            }
            let week_start =
                |d: NaiveDate| d - Duration::days(d.weekday().num_days_from_monday() as i64);
            let base_week = week_start(from);
            let mut d = from.checked_add_signed(Duration::days(1))?;
            for _ in 0..(7 * interval as i64 + 7) {
                let weekday = d.weekday().number_from_monday();
                let weeks = (week_start(d) - base_week).num_days() / 7;
                if days.contains(&weekday) && weeks % interval as i64 == 0 {
                    return Some(d);
                }
                d = d.checked_add_signed(Duration::days(1))?;
            }
            None
        }
        "month" => from.checked_add_months(Months::new(interval)),
        "year" => from.checked_add_months(Months::new(interval * 12)),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }

    #[test]
    fn daily() {
        assert_eq!(next_date("1|day|", d("2026-12-19")), Some(d("2026-12-20")));
        assert_eq!(next_date("3|day|", d("2026-12-30")), Some(d("2027-01-02")));
    }

    #[test]
    fn weekdays_skip_weekend() {
        // 2026-12-18 Cuma → Pazartesi 21 Aralık
        assert_eq!(next_date("1|week|1,2,3,4,5", d("2026-12-18")), Some(d("2026-12-21")));
        // Salı → Çarşamba
        assert_eq!(next_date("1|week|1,2,3,4,5", d("2026-12-22")), Some(d("2026-12-23")));
    }

    #[test]
    fn weekly_and_biweekly() {
        assert_eq!(next_date("1|week|", d("2026-12-19")), Some(d("2026-12-26")));
        // 2026-12-16 Çarşamba, iki haftada bir Pzt+Çar → 28 Aralık Pazartesi
        assert_eq!(next_date("2|week|1,3", d("2026-12-16")), Some(d("2026-12-28")));
        // 2026-12-14 Pazartesi → aynı haftanın Çarşambası
        assert_eq!(next_date("2|week|1,3", d("2026-12-14")), Some(d("2026-12-16")));
    }

    #[test]
    fn monthly_clamps_to_month_end() {
        assert_eq!(next_date("1|month|", d("2027-01-31")), Some(d("2027-02-28")));
        assert_eq!(next_date("1|year|", d("2028-02-29")), Some(d("2029-02-28")));
    }

    #[test]
    fn invalid_rules() {
        assert_eq!(next_date("", d("2026-12-19")), None);
        assert_eq!(next_date("x|day|", d("2026-12-19")), None);
        assert_eq!(next_date("1|hour|", d("2026-12-19")), None);
    }
}
