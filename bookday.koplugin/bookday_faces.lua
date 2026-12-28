-- The screens. Each works as a screen saver and as a desk dashboard.
local Scene = require("bookday_scene")
local Sky = require("bookday_sky")
local T = require("bookday_text")
local Faces = { list = {}, by = {} }
local f = string.format

local function add(id, name, note, clock, draw)
    local e = { id = id, name = name, note = note, clock = clock, draw = draw }
    Faces.list[#Faces.list + 1] = e; Faces.by[id] = e
end

local function base(p, g) p:rect(0, 0, 1072, p.H, g or 255) end
local function temp(c) return c.weather and T.deg(c, T.cur(c).temperature_2m) end
local function sky(c) return c.weather and Scene.words(T.cur(c).weather_code) or "" end
local function foot(p, c, y, right)
    local t = temp(c)
    p:text(t and t .. "  " .. sky(c) or c.set.city or "", 64, y, { size = 42 })
    if right then p:text(right, 1008, y, { size = 42, align = "right", grey = 60 }) end
end
local function svgtag(w, h, body) return f('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">%s</svg>', w, h, w, h, body) end

local function landscape(style) return function(p, c)
    local night, at = T.scene(p, c, { h = p.H, hz = 960, arc = 380, style = style, boat = { 640, 1026, 1 } })
    p:text(T.time(c), 60, 40, { size = 150, bold = true })
    p:text(T.day(c) .. ", " .. T.date(c), 64, 214, { size = 44 })
    if temp(c) then
        p:text(temp(c), 1008, 46, { size = 116, bold = true, align = "right" })
        p:text(sky(c), 1008, 214, { size = 40, align = "right" })
    end
    local y = 1180
    if c.sun then
        p:text("Sunrise", 64, y, { size = 34, grey = 60 }); p:text(T.clock(c, c.sun.sunrise), 64, y + 42, { size = 56, bold = true })
        p:text("Sunset", 1008, y, { size = 34, grey = 60, align = "right" }); p:text(T.clock(c, c.sun.maghrib), 1008, y + 42, { size = 56, bold = true, align = "right" })
    end
    if c.current and c.book_opened then
        p:text(c.current.title, 536, 1350, { size = c.current.sindhi and 46 or 38, align = "center", width = 940 })
    end
    return night, at
end end
add("mountains", "Mountains", "Sun, moon and weather", true, landscape("mountains"))
add("city", "City", "Lights come on at night", true, landscape("city"))
add("river", "River", "A boat through the day", true, landscape("river"))

add("bigclock", "Big clock", "Time, date and weather", true, function(p, c)
    base(p)
    local h, m = T.hm(c)
    p:text(h, 536, 90, { size = 560, bold = true, align = "center" })
    p:text(m, 536, 610, { size = 560, bold = true, align = "center" })
    p:line(64, 1200, 944, 0)
    p:text(T.day(c), 64, 1226, { size = 60, bold = true })
    p:text(T.date(c), 1008, 1232, { size = 52, align = "right" })
    foot(p, c, 1330, c.set.city)
end)

add("analog", "Analog clock", "A classic face", true, function(p, c)
    base(p)
    local b = { '<circle cx="450" cy="450" r="436" fill="#fff" stroke="#000" stroke-width="10"/>' }
    for i = 0, 59 do
        local a, big = i * math.pi / 30, i % 5 == 0
        b[#b + 1] = f('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%d"/>', 450 + math.sin(a) * 416, 450 - math.cos(a) * 416,
            450 + math.sin(a) * (big and 366 or 396), 450 - math.cos(a) * (big and 366 or 396), big and "#000" or "#888", big and 14 or 5)
    end
    local function hand(a, len, w)
        b[#b + 1] = f('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#000" stroke-width="%d" stroke-linecap="round"/>',
            450 - math.sin(a) * 50, 450 + math.cos(a) * 50, 450 + math.sin(a) * len, 450 - math.cos(a) * len, w)
    end
    hand((c.hour % 12) * math.pi / 6, 230, 26); hand(c.t.min * math.pi / 30, 340, 16)
    b[#b + 1] = '<circle cx="450" cy="450" r="24" fill="#000"/>'
    p:svg(svgtag(900, 900, table.concat(b)), 86, 90, 900, 900)
    p:text(T.day(c), 536, 1070, { size = 84, bold = true, align = "center" })
    p:text(T.date(c), 536, 1180, { size = 50, align = "center" })
    foot(p, c, 1330, c.set.city)
end)

local HOURS = { "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve" }
local PARTS = { [5] = "five past", [10] = "ten past", [15] = "a quarter past", [20] = "twenty past", [25] = "twenty-five past", [30] = "half past",
    [35] = "twenty-five to", [40] = "twenty to", [45] = "a quarter to", [50] = "ten to", [55] = "five to" }
function Faces.words(h, m)
    local r = math.floor(m / 5 + 0.5) * 5
    if r == 60 then r = 0; h = h + 1 elseif r > 30 then h = h + 1 end
    local name = HOURS[(h + 11) % 12 + 1]
    return PARTS[r] and PARTS[r] .. " " .. name or name .. " o’clock"
end
add("words", "Time in words", "Half past nine", true, function(p, c)
    base(p)
    p:text("It is about", 80, 190, { size = 70, grey = 70 })
    p:wrap(Faces.words(c.t.hour, c.t.min) .. ".", 76, 300, 920, { size = 170, bold = true, height = 184 })
    p:line(80, 1180, 912, 0)
    p:text(T.day(c) .. ", " .. T.date(c), 80, 1210, { size = 50 })
    if temp(c) then p:text(temp(c) .. ", " .. sky(c):lower(), 80, 1290, { size = 50, grey = 60 }) end
end)

add("weather", "Weather", "By the hour, and 5 days", false, function(p, c)
    base(p)
    p:rect(0, 0, 1072, 500, 240)
    p:text(c.set.city or "Weather", 64, 44, { size = 46 })
    if not c.weather then p:text("No weather loaded yet", 536, 700, { size = 48, align = "center", grey = 60 }); return end
    local w = T.cur(c)
    p:text(T.deg(c, w.temperature_2m), 58, 110, { size = 250, bold = true })
    p:text(sky(c) .. ", feels like " .. T.deg(c, w.apparent_temperature), 64, 410, { size = 44 })
    p:svg(Scene.icon(w.weather_code or 0), 690, 110, 320, 320)
    T.graph(p, c, 540)
    local y = 960
    local items = { { "Rain", (T.daily(c, "precipitation_probability_max", 1) or 0) .. "%" }, { "Wind", T.wind(c, w.wind_speed_10m) },
        { "Humidity", (w.relative_humidity_2m or 0) .. "%" }, { "Sunset", c.sun and T.clock(c, c.sun.maghrib) or "--" } }
    for i, it in ipairs(items) do
        local x = 64 + (i - 1) * 240
        p:text(it[1], x, y, { size = 32, grey = 60 }); p:text(it[2], x, y + 40, { size = 46, bold = true, width = 232 })
    end
    T.week(p, c, 1090)
    p:text("Updated " .. (c.weather_at or ""), 64, 1398, { size = 26, grey = 90 })
end)

add("sky", "Sun and moon", "Daylight and moon phase", false, function(p, c)
    base(p)
    p:text(T.day(c), 64, 50, { size = 100, bold = true }); p:text(T.date(c), 64, 166, { size = 44 })
    if temp(c) then p:text(temp(c), 1008, 50, { size = 100, bold = true, align = "right" }) end
    local s = c.sun
    if s and s.sunrise and s.maghrib then
        local b, function_at = {}, function(t)
            local k = (t - s.sunrise) / (s.maghrib - s.sunrise)
            return 72 + k * 800, 330 - 270 * math.sin(math.pi * k)
        end
        for i = 0, 50 do local x, y = function_at(s.sunrise + i * (s.maghrib - s.sunrise) / 50); b[#b + 1] = f('<circle cx="%.0f" cy="%.0f" r="4" fill="#000"/>', x, y) end
        b[#b + 1] = '<line x1="0" y1="332" x2="944" y2="332" stroke="#888" stroke-width="3"/>'
        if c.hour > s.sunrise and c.hour < s.maghrib then local x, y = function_at(c.hour); b[#b + 1] = Scene.sun(x, y, 38) end
        p:svg(svgtag(944, 400, table.concat(b)), 64, 260, 944, 400)
        p:text("Sunrise " .. T.clock(c, s.sunrise), 64, 640, { size = 40 }); p:text("Sunset " .. T.clock(c, s.maghrib), 1008, 640, { size = 40, align = "right" })
        p:text(T.span(s.maghrib - s.sunrise) .. " of daylight", 536, 710, { size = 40, grey = 60, align = "center" })
    end
    p:rect(0, 800, 1072, p.H - 800, 236)
    p:svg(svgtag(400, 400, Scene.moon(200, 200, 190, c.moon)), 80, 900, 400, 400)
    local name, lit = Sky.phase(c.moon)
    p:wrap(name, 560, 960, 460, { size = 68, bold = true, height = 76 })
    p:text(lit .. "% lit", 560, 1130, { size = 46 })
    local left = math.floor((14.765 - c.moon) % 29.5306 + 0.5)
    p:text(left == 0 and "Full moon tonight" or "Full moon in " .. left .. (left == 1 and " day" or " days"), 560, 1196, { size = 38, grey = 60 })
end)

add("month", "Month", "A calendar page", false, function(p, c)
    base(p)
    p:text(T.months[c.t.month], 60, 50, { size = 130, bold = true }); p:text(tostring(c.t.year), 1008, 104, { size = 60, align = "right", grey = 60 })
    local first = (c.t.wday - c.t.day) % 7 -- 0 is Sunday
    local days = os.date("!*t", os.time{ year = 2000, month = 1, day = 1 }) and T.daysIn(c.t.year, c.t.month)
    local lead = (first - 1) % 7
    for i, d in ipairs({ "M", "T", "W", "T", "F", "S", "S" }) do p:text(d, 64 + (i - .5) * 135, 260, { size = 38, grey = 80, align = "center" }) end
    for d = 1, days do
        local n = lead + d - 1
        local x, y = 64 + (n % 7 + .5) * 135, 340 + math.floor(n / 7) * 134
        local on = d == c.t.day
        if on then p:rect(x - 56, y - 18, 112, 104, 0, 20) end
        p:text(tostring(d), x, y, { size = 58, bold = on, grey = on and 255 or (n % 7 > 4 and 110 or 0), align = "center" })
    end
    p:line(64, 1180, 944, 0)
    p:text(T.day(c) .. " " .. c.t.day, 64, 1206, { size = 56, bold = true })
    p:text("Week " .. T.week_number(c), 1008, 1212, { size = 44, align = "right", grey = 60 })
    foot(p, c, 1310, c.weather and c.set.city or "")
end)

add("world", "World clock", "Six cities at once", true, function(p, c)
    base(p)
    p:text(c.set.city or "Here", 64, 50, { size = 46, grey = 60 })
    p:text(T.time(c), 56, 100, { size = 260, bold = true })
    p:text(T.day(c) .. ", " .. T.date(c), 64, 400, { size = 46 })
    for i, z in ipairs(Sky.cities) do
        local y = 500 + (i - 1) * 150
        local t = os.date("!*t", c.utc + Sky.offset(z, c.utc) * 3600)
        p:line(64, y, 944)
        p:text(z[1], 64, y + 26, { size = 52 })
        local diff = (os.time{ year = t.year, month = t.month, day = t.day, hour = 12 } - os.time{ year = c.t.year, month = c.t.month, day = c.t.day, hour = 12 }) / 86400
        p:text((diff > .5 and "Tomorrow" or diff < -.5 and "Yesterday" or "Today") .. ((t.hour < 6 or t.hour >= 20) and ", night" or ", day"), 64, y + 90, { size = 30, grey = 80 })
        p:text(T.clock(c, t.hour + t.min / 60), 1008, y + 32, { size = 88, bold = true, align = "right" })
    end
end)

add("year", "Year in dots", "One dot for every day", false, function(p, c)
    base(p)
    local len = T.daysIn(c.t.year, 2) == 29 and 366 or 365
    local n = c.yday
    for i = 1, len do
        local x, y = 64 + ((i - 1) % 19 + .5) * 49.7, 70 + math.floor((i - 1) / 19) * 52
        if i == n then p:circle(x, y, 20, 0) elseif i < n then p:circle(x, y, 13, 90) else p:circle(x, y, 13, 190, 4) end
    end
    p:text(tostring(c.t.year), 64, 1170, { size = 130, bold = true })
    p:text(math.floor(n / len * 100 + .5) .. "% complete", 1008, 1176, { size = 48, align = "right" })
    p:text((len - n) .. (len - n == 1 and " day left" or " days left"), 1008, 1240, { size = 48, align = "right", grey = 60 })
    p:text(T.day(c) .. ", " .. T.date(c), 64, 1340, { size = 44 })
end)

add("day", "Big date", "Quiet and simple", false, function(p, c)
    base(p)
    p:text(T.day(c), 536, 130, { size = 100, align = "center" })
    p:text(tostring(c.t.day), 536, 230, { size = 780, bold = true, align = "center" })
    p:text(T.months[c.t.month] .. " " .. c.t.year, 536, 1100, { size = 76, align = "center" })
    if temp(c) then p:text(temp(c) .. ", " .. sky(c):lower(), 536, 1250, { size = 50, align = "center", grey = 60 }) end
end)

add("reading", "My book", "The cover you are reading", false, function(p, c)
    base(p)
    local b = c.current
    if not b then p:text("No book opened yet", 536, 640, { size = 50, align = "center", grey = 60 }); return end
    local ok = b.cover and p:picture(b.cover, 136, 90, 800, 1020, { center = true })
    if not ok then T.cover(p, b, 216, 90, 640, 1020) end
    p:text(b.title, 536, 1160, { size = b.sindhi and 66 or 52, bold = true, align = "center", width = 960 })
    p:text(T.day(c) .. ", " .. T.date(c) .. (temp(c) and "  " .. temp(c) or ""), 536, 1300, { size = 42, align = "center", grey = 60 })
end)

add("shelf", "My shelf", "Twelve of your books", false, function(p, c)
    base(p)
    p:text(T.day(c) .. ", " .. T.date(c), 64, 44, { size = 46, bold = true })
    if temp(c) then p:text(temp(c), 1008, 44, { size = 46, bold = true, align = "right" }) end
    for i = 1, 12 do
        local b = c.books[(i - 1 + c.yday) % math.max(#c.books, 1) + 1]
        if b and i <= #c.books then
            local x, y = 64 + (i - 1) % 4 * 242, 150 + math.floor((i - 1) / 4) * 424
            if not (b.cover and p:picture(b.cover, x, y, 218, 350, { bottom = true })) then T.cover(p, b, x, y + 30, 206, 320) end
        end
    end
    for r = 0, 2 do p:rect(32, 502 + r * 424, 1008, 12, 170) end
end)

function Faces.get(id, c)
    if id == "mix" then return Faces.list[c.yday % #Faces.list + 1] end
    return Faces.by[id] or Faces.by.mountains
end

return Faces
