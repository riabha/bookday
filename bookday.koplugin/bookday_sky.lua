-- Prayer times, moon phase and Hijri date. Pure maths, no KOReader needed.
local Sky = {}
local rad, deg = math.rad, math.deg
local sin, cos, tan, acos, atan, abs, floor = math.sin, math.cos, math.tan, math.acos, math.atan, math.abs, math.floor

function Sky.julian(y, m, d)
    if m <= 2 then y = y - 1; m = m + 12 end
    local a = floor(y / 100)
    return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + d + 2 - a + floor(a / 4) - 1524.5
end

-- Times are decimal hours, local time. tz is in hours. asr is 2 for Hanafi, 1 for Shafi.
function Sky.prayers(y, m, d, lat, lon, tz, asr, fajr_angle, isha_angle)
    local D = Sky.julian(y, m, d) - lon / 360 - 2451545 + 0.5
    local g = rad((357.529 + 0.98560028 * D) % 360)
    local q = (280.459 + 0.98564736 * D) % 360
    local L = rad(q + 1.915 * sin(g) + 0.020 * sin(2 * g))
    local e = rad(23.439 - 0.00000036 * D)
    local ra = deg(math.atan2(cos(e) * sin(L), cos(L))) / 15 % 24
    local dec = math.asin(sin(e) * sin(L))
    local eq = (q / 15 - ra + 12) % 24 - 12
    local noon = 12 + tz - lon / 15 - eq
    local p = rad(lat)
    local function hours(c)
        if c < -1 or c > 1 then return nil end
        return deg(acos(c)) / 15
    end
    local function angle(a) return hours((-sin(rad(a)) - sin(p) * sin(dec)) / (cos(p) * cos(dec))) end
    local as = hours((sin(atan(1 / ((asr or 2) + tan(abs(p - dec))))) - sin(p) * sin(dec)) / (cos(p) * cos(dec)))
    local set = angle(0.833)
    local f, i = angle(fajr_angle or 18), angle(isha_angle or 18)
    return {
        fajr = f and noon - f, sunrise = set and noon - set, zuhr = noon + 1 / 60,
        asr = as and noon + as, maghrib = set and noon + set, isha = i and noon + i,
    }
end

-- Age in days since new moon, and lit fraction.
function Sky.moon(y, m, d, hour_utc)
    local age = (Sky.julian(y, m, d) + (hour_utc or 0) / 24 - 2451550.26) % 29.530588853
    return age, (1 - cos(2 * math.pi * age / 29.530588853)) / 2
end

local months = { "Muharram", "Safar", "Rabi I", "Rabi II", "Jumada I", "Jumada II", "Rajab", "Shaban",
    "Ramadan", "Shawwal", "Dhul Qadah", "Dhul Hijjah" }

-- Tabular calendar. shift moves it by whole days to match the local moon sighting.
function Sky.hijri(y, m, d, shift)
    local n = floor(Sky.julian(y, m, d) + 0.5) + (shift or 0) - 1948440 + 10632
    local c = floor((n - 1) / 10631)
    n = n - 10631 * c + 354
    local j = floor((10985 - n) / 5316) * floor(50 * n / 17719) + floor(n / 5670) * floor(43 * n / 15238)
    n = n - floor((30 - j) / 15) * floor(17719 * j / 50) - floor(j / 16) * floor(15238 * j / 43) + 29
    local hm = floor(24 * n / 709)
    return n - floor(709 * hm / 24), months[hm], 30 * c + j - 30
end

-- Name of the moon's phase and how much is lit.
function Sky.phase(age)
    local lit = math.floor((1 - cos(2 * math.pi * age / 29.530588853)) * 50 + 0.5)
    local n = { "New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent" }
    return n[floor(age / 29.530588853 * 8 + 0.5) % 8 + 1], lit
end

-- City, hours from UTC in winter, and which summer-time rule it follows.
Sky.cities = { { "New York", -5, "us" }, { "London", 0, "eu" }, { "Dubai", 4 }, { "Singapore", 8 }, { "Tokyo", 9 }, { "Sydney", 10, "au" } }

-- Seconds since 1970 of the nth Sunday (or last, when n is 0) of a month, at an hour UTC.
local function sunday(y, m, n, hour)
    local function day(d) return Sky.julian(y, m, d) - 2440587.5 end
    local first = day(1)
    local s = first + (3 - floor(first + 0.5)) % 7 -- day 3 of 1970 was a Sunday
    if n > 0 then s = s + 7 * (n - 1) else
        local nexty, nextm = m == 12 and y + 1 or y, m % 12 + 1
        local last = Sky.julian(nexty, nextm, 1) - 2440587.5
        while s + 7 < last do s = s + 7 end
    end
    return floor(s + 0.5) * 86400 + hour * 3600
end
Sky.sunday = sunday

function Sky.offset(z, utc)
    local y = os.date("!*t", utc).year
    local summer = false
    if z[3] == "us" then summer = utc >= sunday(y, 3, 2, 2 - z[2]) and utc < sunday(y, 11, 1, 1 - z[2])
    elseif z[3] == "eu" then summer = utc >= sunday(y, 3, 0, 1) and utc < sunday(y, 10, 0, 1)
    elseif z[3] == "au" then summer = utc < sunday(y, 4, 1, 3 - 11) or utc >= sunday(y, 10, 1, 2 - z[2]) end
    return z[2] + (summer and 1 or 0)
end

function Sky.clock(h)
    if not h then return "--:--" end
    local t = floor(h * 60 + 0.5) % 1440
    local hh = floor(t / 60)
    return string.format("%d:%02d", (hh + 11) % 12 + 1, t % 60)
end

return Sky
