-- Every page. Each one draws itself and returns the areas that can be tapped.
local Paint = require("bookday_paint")
local Scene = require("bookday_scene")
local Sky = require("bookday_sky")
local Pages = {}

local DAYS = { "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday" }
local MONTHS = { "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" }
local NAMES = { { "fajr", "Fajr" }, { "zuhr", "Zuhr" }, { "asr", "Asr" }, { "maghrib", "Maghrib" }, { "isha", "Isha" } }

local function date(c) return c.t.day .. " " .. MONTHS[c.t.month] end
local function deg(v) return v and string.format("%d°", math.floor(v + 0.5)) or "--" end
local function hijri(c, short) local d, m, y = Sky.hijri(c.t.year, c.t.month, c.t.day, c.set.hijri_shift); return short and d .. " " .. m or d .. " " .. m .. " " .. y end
local function cur(c) return c.weather and c.weather.current or {} end
local function daily(c, k, i) return c.weather and c.weather.daily and c.weather.daily[k] and c.weather.daily[k][i] end
local function span(h)
    local m = math.max(0, math.floor(h * 60 + 0.5))
    if m < 60 then return m .. " min" end
    return math.floor(m / 60) .. " h " .. (m % 60 > 0 and m % 60 .. " min" or "")
end

function Pages.nextPrayer(c)
    if not c.prayers then return nil end
    for _, n in ipairs(NAMES) do
        local t = c.prayers[n[1]]
        if t and t > c.hour then return n[2], t, t - c.hour end
    end
    if c.tomorrow.fajr then return "Fajr", c.tomorrow.fajr, c.tomorrow.fajr + 24 - c.hour end
end

local ICONS = {
    Home = '<path d="M8 26 30 8l22 18v26H36V36H24v16H8z"/>',
    Books = '<path d="M8 10h12v42H8zM24 10h12v42H24zM41 12l10-2 6 41-10 2z"/>',
    Today = '<path d="M8 14h44v38H8zM8 25h44M19 7v12M41 7v12"/>',
    Settings = '<path d="M8 16h26M46 16h6M8 32h6M26 32h26M8 48h22M42 48h10"/><circle cx="40" cy="16" r="6"/><circle cx="20" cy="32" r="6"/><circle cx="36" cy="48" r="6"/>',
    Kindle = '<path d="M34 8H12v44h22M26 30h28M44 20l10 10-10 10"/>',
}
local function nav(p, c, on)
    local z, w = {}, 1072 / 5
    local top = p.H - 132
    p:rect(0, top, 1072, 132, 255)
    for i, n in ipairs({ "Home", "Books", "Today", "Settings", "Kindle" }) do
        local x = (i - 1) * w
        p:svg('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60"><g fill="' .. (n == on and "#000" or "none")
            .. '" stroke="#000" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' .. ICONS[n] .. "</g></svg>", x + w / 2 - 29, top + 14, 58, 58)
        p:text(n, x + w / 2, top + 78, { size = 28, bold = n == on, grey = n == on and 0 or 60, align = "center" })
        z[#z + 1] = { x = x, y = top, w = w, h = 132, go = n:lower() }
    end
    return z
end

local function scene(p, c, o)
    local night = c.prayers and c.prayers.isha and (c.hour >= c.prayers.isha or c.hour < (c.prayers.fajr or 5))
    local rise, set = c.prayers and c.prayers.sunrise or 6.5, c.prayers and c.prayers.maghrib or 18
    local data, at = Scene.svg{
        h = o.h, hz = o.hz, arc = o.arc, now = c.hour, rise = rise, set = set, night = night, age = c.moon,
        dots = c.prayers and { c.prayers.zuhr, c.prayers.asr } or {}, wx = cur(c).weather_code, boat = o.boat, palms = o.palms, moon = o.moon, stars = o.stars,
    }
    p:svg(data, 0, 0, 1072, o.h)
    return night, at
end

function Pages.home(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    scene(p, c, { h = 700, hz = 560, arc = 200, boat = { 560, 622, .8 }, palms = .62, moon = { 800, 340, 74 }, stars = 270 })
    p:text(string.format("%d:%02d", (c.t.hour + 11) % 12 + 1, c.t.min), 60, 40, { size = 170, bold = true })
    p:text(DAYS[c.t.wday] .. ", " .. date(c), 64, 212, { size = 40 })
    if c.weather then p:text(deg(cur(c).temperature_2m), 1008, 46, { size = 88, bold = true, align = "right" }) end
    local name, at, left = Pages.nextPrayer(c)
    local z = {}
    local b = c.current
    if b then
        local w = 300
        if b.cover then
            p:rect(56, 632, 296, 466, 255)
            w = p:picture(b.cover, 64, 640, 300, 450) or 300
            p:frame(56, 632, w + 16, 466, 3, 0)
        else
            Pages.plainCover(p, b, 64, 640, 281, 450)
        end
        p:text(c.book_opened and "Continue reading" or "New in your library", 400, 724, { size = 34, grey = 60 })
        p:wrap(b.title, 400, 768, 608, { size = b.sindhi and 76 or 60, bold = true, lines = 3, height = b.sindhi and 96 or 68 })
        z[#z + 1] = { x = 40, y = 700, w = 1000, h = 400, book = b }
    else
        p:wrap("Your books will appear here.", 64, 760, 900, { size = 48 })
    end
    p:rect(64, 1136, 944, 150, 240, 18)
    if name then
        p:text("Next prayer, in " .. span(left), 98, 1158, { size = 30, grey = 60 })
        p:text(name, 98, 1200, { size = 48, bold = true })
        p:text(Sky.clock(at), 974, 1168, { size = 68, bold = true, align = "right" })
    else
        p:text("Tap to set your city for weather and prayers", 98, 1188, { size = 38 })
    end
    z[#z + 1] = { x = 64, y = 1136, w = 944, h = 150, go = name and "today" or "city" }
    for _, n in ipairs(nav(p, c, "Home")) do z[#z + 1] = n end
    return z
end

function Pages.plainCover(p, b, x, y, w, h)
    p:rect(x, y, w, h, 236)
    p:frame(x, y, w, h, 2, 0)
    local size = w > 250 and 40 or 22
    p:wrap(b.title, x + w * .09, y + h * .14, w * .82, { size = b.sindhi and size * 1.3 or size, bold = true, lines = 5, height = size * (b.sindhi and 1.6 or 1.2) })
    p:line(x + w * .09, y + h - h * .16, w * .82, 120)
    p:text(b.ext:upper(), x + w * .09, y + h - h * .13, { size = size * .8, grey = 90 })
end

Pages.per_page = 9
function Pages.books(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text("Books", 64, 44, { size = 84, bold = true })
    local z, x = {}, 64
    for _, t in ipairs({ "All", "English", "Sindhi", "PDF" }) do
        local w = p:measure(t, { size = 34 }) + 56
        if t == c.filter then p:rect(x, 164, w, 62, 220, 31) end
        p:frame(x, 164, w, 62, 3, 0, 31)
        p:text(t, x + w / 2, 174, { size = 34, align = "center", bold = false })
        z[#z + 1] = { x = x, y = 150, w = w, h = 90, filter = t }
        x = x + w + 18
    end
    local list = {}
    for _, b in ipairs(c.books) do
        if c.filter == "All" or (c.filter == "PDF" and b.ext == "pdf") or (c.filter == "Sindhi" and b.sindhi)
            or (c.filter == "English" and not b.sindhi and b.ext ~= "pdf") then list[#list + 1] = b end
    end
    local pages = math.max(1, math.ceil(#list / Pages.per_page))
    c.page = math.max(1, math.min(c.page, pages)); c.pages = pages
    p:text(#list .. (#list == 1 and " book" or " books"), 1008, 84, { size = 32, grey = 60, align = "right" })
    for i = 1, Pages.per_page do
        local b = list[(c.page - 1) * Pages.per_page + i]
        if b then
            local col, row = (i - 1) % 3, math.floor((i - 1) / 3)
            local bx, by = 64 + col * 327, 252 + row * 336
            local w, h, left = nil, nil, bx + 55
            if b.cover then w, h, left = p:picture(b.cover, bx, by, 290, 262, { center = true, bottom = true }) end
            if not w then Pages.plainCover(p, b, bx + 58, by, 174, 262); w, left = 174, bx + 58 end
            p:rect(bx, by + 264, 290, 5, 170)
            p:text(b.title, bx + 145, by + 274, { size = b.sindhi and 36 or 28, align = "center", width = 300 })
            z[#z + 1] = { x = bx, y = by, w = 290, h = 325, book = b }
        end
    end
    if #list == 0 then p:text("No books here yet", 536, 640, { size = 44, align = "center", grey = 60 }) end
    if pages > 1 then
        p:text("Page " .. c.page .. " of " .. pages, 536, 1268, { size = 30, align = "center", grey = 60 })
        if c.page > 1 then p:text("Back", 64, 1262, { size = 36, bold = true }); z[#z + 1] = { x = 40, y = 1246, w = 240, h = 70, turn = -1 } end
        if c.page < pages then p:text("Next", 1008, 1262, { size = 36, bold = true, align = "right" }); z[#z + 1] = { x = 800, y = 1246, w = 240, h = 70, turn = 1 } end
    end
    for _, n in ipairs(nav(p, c, "Books")) do z[#z + 1] = n end
    return z
end

function Pages.today(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text(DAYS[c.t.wday], 60, 40, { size = 116, bold = true })
    p:text(date(c), 64, 170, { size = 42 })
    p:text(hijri(c), 64, 222, { size = 36, grey = 60 })
    if c.weather then
        p:text(deg(cur(c).temperature_2m), 1008, 40, { size = 116, bold = true, align = "right" })
        p:text(Scene.words(cur(c).weather_code), 1008, 170, { size = 42, align = "right" })
    end
    local z = {}
    if c.prayers then
        local top, bottom, a, b = 330, 880, 5, 20.5
        local function y(t) return top + (math.max(a, math.min(b, t)) - a) * (bottom - top) / (b - a) end
        p:rect(280, top, 6, bottom - top, 190)
        p:rect(278, top, 10, math.max(0, y(c.hour) - top), 0)
        local nextname = Pages.nextPrayer(c)
        local last = 0
        for _, n in ipairs(NAMES) do
            local t = c.prayers[n[1]]
            if t then
                local yy = y(t)
                p:circle(283, yy, 16, 0, 6)
                local ly = math.max(yy, last + 62); last = ly
                local on = n[2] == nextname and t > c.hour
                if on then p:rect(330, ly - 38, 678, 76, 232, 14) end
                p:text(Sky.clock(t), 244, ly - 26, { size = 44, bold = true, align = "right" })
                p:text(n[2], 360, ly - 24, { size = 42, bold = on })
                if on then p:text("in " .. span(t - c.hour), 980, ly - 18, { size = 34, align = "right" }) end
            end
        end
        p:text("Sunrise " .. Sky.clock(c.prayers.sunrise), 64, 916, { size = 34, grey = 60 })
        p:text("Sunset " .. Sky.clock(c.prayers.maghrib), 1008, 916, { size = 34, grey = 60, align = "right" })
    else
        p:wrap("Set your city to see prayer times and weather.", 64, 460, 900, { size = 52 })
        z[#z + 1] = { x = 0, y = 320, w = 1072, h = 500, go = "city" }
    end
    p:rect(32, 978, 1008, 300, 243, 18)
    if c.weather and c.weather.daily then
        for i = 2, 6 do
            local x = 32 + 1008 / 5 * (i - 1.5)
            local code = daily(c, "weather_code", i)
            if code then
                p:text(DAYS[(c.t.wday + i - 2) % 7 + 1]:sub(1, 3), x, 996, { size = 36, align = "center" })
                p:svg(Scene.icon(code), x - 62, 1036, 124, 124)
                p:text(deg(daily(c, "temperature_2m_max", i)), x, 1160, { size = 40, bold = true, align = "center" })
                p:text(deg(daily(c, "temperature_2m_min", i)), x, 1212, { size = 34, grey = 60, align = "center" })
            end
        end
    else
        p:text("Tap here to load the weather", 536, 1106, { size = 42, align = "center" })
    end
    z[#z + 1] = { x = 32, y = 978, w = 1008, h = 300, go = "refresh" }
    for _, n in ipairs(nav(p, c, "Today")) do z[#z + 1] = n end
    return z
end

function Pages.settings(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text("Settings", 64, 44, { size = 84, bold = true })
    p:text("BookDay " .. c.version, 1008, 84, { size = 32, grey = 60, align = "right" })
    local z, y = {}, 172
    local function row(title, note, value, go, on)
        p:text(title, 64, y + (note and 10 or 28), { size = 40 })
        if note then p:text(note, 64, y + 58, { size = 28, grey = 60, width = 640 }) end
        if on ~= nil then
            p:rect(904, y + 22, 104, 58, on and 0 or 255, 29); p:frame(904, y + 22, 104, 58, 4, 0, 29)
            p:circle(on and 979 or 933, y + 51, 18, on and 255 or 0)
        else
            p:text(value, 1008, y + 30, { size = 36, bold = true, align = "right", width = 420 })
        end
        p:line(64, y + 104, 944)
        z[#z + 1] = { x = 0, y = y, w = 1072, h = 106, go = go }
        y = y + 106
    end
    local s = c.set
    row("City", "Weather and prayer times", s.city or "Choose", "city")
    row("Asr", "Later time or earlier time", s.asr == 1 and "Shafi" or "Hanafi", "asr")
    row("Hijri date", "Match your local moon sighting", (s.hijri_shift or 0) == 0 and "No change" or string.format("%+d day", s.hijri_shift), "hijri")
    row("River screen saver", "While BookDay is open", nil, "sleep", s.sleep ~= false)
    row("Open with KOReader", "BookDay appears first", nil, "autostart", s.autostart ~= false)
    row("Desk clock", "Keep the Kindle on its charger", "Open", "clock")
    row("Weather", c.weather_note .. ", from Open-Meteo", "Update", "refresh")
    row("New version", c.update_note or "Installs only when you choose", c.update_word or "Check", "update")
    if c.has_previous then row("Previous version", "In case of a problem", "Go back", "goback") end
    row("KOReader files", "The plain file list", "Open", "files")
    for _, n in ipairs(nav(p, c, "Settings")) do z[#z + 1] = n end
    return z
end

function Pages.clock(p, c)
    scene(p, c, { h = p.H, hz = 1010, arc = 330, boat = { 610, 1080, 1.1 } })
    p:text(string.format("%d:%02d", (c.t.hour + 11) % 12 + 1, c.t.min), 536, 30, { size = 320, bold = true, align = "center" })
    p:text(DAYS[c.t.wday] .. ", " .. date(c), 64, 400, { size = 46 })
    if c.weather then p:text(deg(cur(c).temperature_2m), 1008, 400, { size = 46, bold = true, align = "right" }) end
    local name, at, left = Pages.nextPrayer(c)
    if name then
        p:text("Next prayer", 64, 1206, { size = 32, grey = 60 })
        p:text(name .. " " .. Sky.clock(at), 64, 1246, { size = 62, bold = true })
        p:text("in " .. span(left), 64, 1322, { size = 36 })
    end
    p:text(hijri(c), 1008, 1322, { size = 36, align = "right" })
    return { { x = 0, y = 0, w = 1072, h = p.H, go = "home" } }
end

function Pages.sleep(p, c)
    local night, at = scene(p, c, { h = p.H, hz = 900, arc = 400, boat = { 640, 966, 1 } })
    p:text(night and "Good night" or DAYS[c.t.wday], 60, 46, { size = 116, bold = true })
    p:text((night and DAYS[c.t.wday] .. ", " or "") .. date(c), 64, 178, { size = 44 })
    if not night then p:text(hijri(c, true), 64, 234, { size = 38, grey = 60 }) end
    if c.weather then
        if night then
            p:text(deg(cur(c).temperature_2m), 64, 262, { size = 116, bold = true })
            p:text(Scene.words(cur(c).weather_code), 64, 390, { size = 40 })
        else
            p:text(deg(cur(c).temperature_2m), 1008, 46, { size = 116, bold = true, align = "right" })
            p:text(Scene.words(cur(c).weather_code), 1008, 178, { size = 40, align = "right" })
        end
    end
    if c.prayers and not night then
        local x, y = at(c.prayers.zuhr); p:text("Zuhr " .. Sky.clock(c.prayers.zuhr), x, y - 62, { size = 32, align = "center" })
        x, y = at(c.prayers.asr); p:text("Asr " .. Sky.clock(c.prayers.asr), x - 26, y - 8, { size = 32, align = "right" })
    end
    if c.prayers then
        local late = c.hour >= (c.prayers.isha or 24)
        local pr = late and c.tomorrow or c.prayers
        for i, n in ipairs(NAMES) do
            local x = 64 + (i - 1) * 944 / 4
            local al = i == 1 and "left" or i == 5 and "right" or "center"
            p:text(n[2], x, 1110, { size = 34, grey = 60, align = al })
            p:text(Sky.clock(pr[n[1]]), x, 1152, { size = 50, bold = true, align = al })
        end
        if late then p:text("Tomorrow", 64, 1070, { size = 28, grey = 60 }) end
    end
    if c.current and c.book_opened then
        p:text("Reading", 64, 1256, { size = 30, grey = 60 })
        p:text(c.current.title, 64, 1296, { size = c.current.sindhi and 54 or 44, bold = true, width = 944 })
    end
    if c.battery then p:text("Battery " .. c.battery .. "%", 1008, 1256, { size = 30, grey = 60, align = "right" }) end
    return {}
end

return Pages
