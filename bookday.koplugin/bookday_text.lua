-- Words, dates, units and the small drawings that several pages share.
local Scene = require("bookday_scene")
local T = {}
T.days = { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" }
T.months = { "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" }

function T.day(c) return T.days[c.t.wday] end
function T.date(c) return c.t.day .. " " .. T.months[c.t.month] end
function T.daysIn(y, m)
    if m == 2 then return (y % 4 == 0 and (y % 100 ~= 0 or y % 400 == 0)) and 29 or 28 end
    return (m == 4 or m == 6 or m == 9 or m == 11) and 30 or 31
end
function T.week_number(c) -- ISO week: the week belongs to the year its Thursday is in
    local wd = (c.t.wday + 5) % 7 + 1
    local th = os.date("!*t", os.time{ year = c.t.year, month = c.t.month, day = c.t.day + 4 - wd, hour = 12 })
    return math.floor((th.yday - 1) / 7) + 1
end
function T.clock(c, h)
    if not h then return "--:--" end
    local m = math.floor(h * 60 + 0.5) % 1440
    local hh = math.floor(m / 60)
    if c.set.h24 then return string.format("%02d:%02d", hh, m % 60) end
    return string.format("%d:%02d", (hh + 11) % 12 + 1, m % 60)
end
function T.time(c) return T.clock(c, c.hour) end
function T.hm(c) return T.time(c):match("(%d+):(%d+)") end
function T.span(h)
    local m = math.max(0, math.floor(h * 60 + 0.5))
    if m < 60 then return m .. " min" end
    return math.floor(m / 60) .. " h" .. (m % 60 > 0 and " " .. m % 60 .. " min" or "")
end
function T.cur(c) return c.weather and c.weather.current or {} end
function T.daily(c, k, i) local d = c.weather and c.weather.daily; return d and d[k] and d[k][i] end
function T.num(c, v) return c.set.fahrenheit and v * 9 / 5 + 32 or v end
function T.deg(c, v) return type(v) == "number" and string.format("%d°", math.floor(T.num(c, v) + 0.5)) or "--" end
function T.wind(c, v) return c.set.fahrenheit and math.floor((v or 0) * .621 + .5) .. " mph" or math.floor((v or 0) + .5) .. " km/h" end

function T.isNight(c)
    local s = c.sun
    if s and s.sunrise and s.maghrib then return c.hour < s.sunrise - .5 or c.hour > s.maghrib + .5 end
    return c.hour < 6 or c.hour > 19
end
function T.scene(p, c, o)
    local night = T.isNight(c)
    local data, at = Scene.svg{
        h = o.h, hz = o.hz, arc = o.arc, now = c.hour, rise = c.sun and c.sun.sunrise or 6.5, set = c.sun and c.sun.maghrib or 18, night = night, age = c.moon,
        dots = c.prayers and { c.prayers.zuhr, c.prayers.asr } or {}, wx = T.cur(c).weather_code, boat = o.boat, palms = o.palms, moon = o.moon, stars = o.stars, style = o.style, k = o.k,
    }
    p:svg(data, 0, 0, 1072, o.h)
    return night, at
end

-- Today's temperature, from 6 in the morning to midnight.
function T.graph(p, c, y)
    local h = c.weather and c.weather.hourly and c.weather.hourly.temperature_2m
    if type(h) ~= "table" or #h < 25 then return false end
    local v, lo, hi = {}, 999, -999
    for i = 0, 9 do local t = h[7 + i * 2] or h[#h]; v[i] = t; lo = math.min(lo, t); hi = math.max(hi, t) end
    local function X(i) return 40 + i * 96 end
    local function Y(t) return 230 - (t - lo) / math.max(hi - lo, 1) * 160 end
    local pts = {}
    for i = 0, 9 do pts[#pts + 1] = string.format("%.0f %.0f", X(i), Y(v[i])) end
    local line = table.concat(pts, "L")
    p:svg('<svg xmlns="http://www.w3.org/2000/svg" width="944" height="290" viewBox="0 0 944 290"><path d="M40 285L' .. line .. 'L904 285Z" fill="#ddd"/><path d="M' .. line
        .. '" fill="none" stroke="#000" stroke-width="7" stroke-linejoin="round"/></svg>', 64, y, 944, 290)
    for i = 0, 9 do
        p:text(T.deg(c, v[i]), 64 + X(i), y + Y(v[i]) - 50, { size = 32, bold = true, align = "center" })
        local hr = (6 + i * 2) % 24
        p:text(c.set.h24 and string.format("%02d", hr) or tostring((hr + 11) % 12 + 1), 64 + X(i), y + 298, { size = 28, grey = 60, align = "center" })
    end
    return true
end

function T.week(p, c, y)
    p:rect(32, y, 1008, 292, 243, 18)
    for i = 2, 6 do
        local x = 32 + 1008 / 5 * (i - 1.5)
        local code = T.daily(c, "weather_code", i)
        if code then
            p:text(T.days[(c.t.wday + i - 2) % 7 + 1]:sub(1, 3), x, y + 16, { size = 36, align = "center" })
            p:svg(Scene.icon(code), x - 60, y + 56, 120, 120)
            p:text(T.deg(c, T.daily(c, "temperature_2m_max", i)), x, y + 176, { size = 40, bold = true, align = "center" })
            p:text(T.deg(c, T.daily(c, "temperature_2m_min", i)), x, y + 228, { size = 34, grey = 60, align = "center" })
        end
    end
end

function T.cover(p, b, x, y, w, h)
    p:rect(x, y, w, h, 236); p:frame(x, y, w, h, 2, 0)
    local size = w > 500 and 80 or w > 250 and 40 or 23
    for word in b.title:gmatch("%S+") do -- keep long words whole
        local wide = p:measure(word, { size = b.sindhi and size * 1.3 or size, bold = true })
        if wide > w * .82 then size = math.max(16, size * w * .82 / wide * .98) end
    end
    p:wrap(b.title, x + w * .09, y + h * .14, w * .82, { size = b.sindhi and size * 1.3 or size, bold = true, lines = 5, height = size * (b.sindhi and 1.6 or 1.2) })
    p:line(x + w * .09, y + h - h * .16, w * .82, 120)
    p:text(b.ext:upper(), x + w * .09, y + h - h * .13, { size = size * .8, grey = 90 })
end

return T
