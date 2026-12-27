-- The pages you move between. Each one draws itself and returns the areas that can be tapped.
local lfs = require("libs/libkoreader-lfs")
local Faces = require("bookday_faces")
local Scene = require("bookday_scene")
local Sky = require("bookday_sky")
local T = require("bookday_text")
local Pages = { faces = Faces }
local HERE = "plugins/bookday.koplugin/"
local NAMES = { { "fajr", "Fajr" }, { "zuhr", "Zuhr" }, { "asr", "Asr" }, { "maghrib", "Maghrib" }, { "isha", "Isha" } }

local function nextPrayer(c)
    for _, n in ipairs(NAMES) do
        local t = c.prayers[n[1]]
        if t and t > c.hour then return n[2], t, t - c.hour end
    end
    if c.tomorrow.fajr then return "Fajr", c.tomorrow.fajr, c.tomorrow.fajr + 24 - c.hour end
end
local function nextEvent(c)
    if c.prayers then return "Next prayer", nextPrayer(c) end
    local s = c.sun
    if not s or not s.sunrise or not s.maghrib then return end
    if c.hour < s.sunrise then return "Next", "Sunrise", s.sunrise, s.sunrise - c.hour end
    if c.hour < s.maghrib then return "Next", "Sunset", s.maghrib, s.maghrib - c.hour end
    if c.tomorrow.sunrise then return "Next", "Sunrise", c.tomorrow.sunrise, c.tomorrow.sunrise + 24 - c.hour end
end

local ICONS = {
    Home = '<path d="M8 26 30 8l22 18v26H36V36H24v16H8z"/>',
    Books = '<path d="M8 10h12v42H8zM24 10h12v42H24zM41 12l10-2 6 41-10 2z"/>',
    Today = '<path d="M8 14h44v38H8zM8 25h44M19 7v12M41 7v12"/>',
    Settings = '<path d="M8 16h26M46 16h6M8 32h6M26 32h26M8 48h22M42 48h10"/><circle cx="40" cy="16" r="6"/><circle cx="20" cy="32" r="6"/><circle cx="36" cy="48" r="6"/>',
    Kindle = '<path d="M34 8H12v44h22M26 30h28M44 20l10 10-10 10"/>',
}
local function nav(p, z, on)
    local w, top = 1072 / 5, p.H - 132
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

function Pages.home(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    T.scene(p, c, { h = 700, hz = 560, arc = 200, boat = { 560, 622, .8 }, palms = .62, moon = { 800, 340, 74 }, stars = 270, style = c.set.picture, k = .66 })
    p:text(T.time(c), 60, 40, { size = 170, bold = true })
    p:text(T.day(c) .. ", " .. T.date(c), 64, 212, { size = 40 })
    if c.weather then
        p:text(T.deg(c, T.cur(c).temperature_2m), 1008, 46, { size = 88, bold = true, align = "right" })
        p:text(Scene.words(T.cur(c).weather_code), 1008, 146, { size = 34, align = "right" })
    end
    local z, b = {}, c.current
    if b then
        local w
        if b.cover then
            p:rect(56, 632, 296, 466, 255)
            w = p:picture(b.cover, 64, 640, 300, 450)
            if w then p:frame(56, 632, w + 16, 466, 3, 0) end
        end
        if not w then T.cover(p, b, 64, 640, 281, 450) end
        p:text(c.book_opened and "Continue reading" or "New in your library", 400, 724, { size = 34, grey = 60 })
        p:wrap(b.title, 400, 768, 608, { size = b.sindhi and 76 or 60, bold = true, lines = 3, height = b.sindhi and 96 or 68 })
        z[#z + 1] = { x = 40, y = 700, w = 1000, h = 400, book = b }
    else
        p:wrap("Your books will appear here.", 64, 760, 900, { size = 48 })
    end
    p:rect(64, 1136, 944, 150, 240, 18)
    local kind, name, at, left = nextEvent(c)
    if name then
        p:text(kind .. ", in " .. T.span(left), 98, 1158, { size = 30, grey = 60 })
        p:text(name, 98, 1200, { size = 48, bold = true })
        p:text(T.clock(c, at), 974, 1168, { size = 68, bold = true, align = "right" })
    else
        p:text("Tap to set your city for the weather", 98, 1188, { size = 38 })
    end
    z[#z + 1] = { x = 64, y = 1136, w = 944, h = 150, go = c.set.city and "today" or "city" }
    return nav(p, z, "Home")
end

Pages.per_page = 9
function Pages.books(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text("Books", 64, 44, { size = 84, bold = true })
    -- A tab for right-to-left titles appears only when there are some, named after the language they use.
    local other
    for _, b in ipairs(c.books) do
        if b.sindhi then
            other = other or "Arabic script"
            if b.title:find("ٻ") or b.title:find("ڊ") or b.title:find("ڄ") or b.title:find("ڻ") or b.title:find("ڦ") then other = "Sindhi"; break end
        end
    end
    local tabs = { "All", "Opened", "PDF" }
    if other then table.insert(tabs, 3, other) end
    local z, x, list = {}, 64, {}
    for _, t in ipairs(tabs) do
        local w = p:measure(t, { size = 34 }) + 56
        if t == c.filter then p:rect(x, 164, w, 62, 220, 31) end
        p:frame(x, 164, w, 62, 3, 0, 31)
        p:text(t, x + w / 2, 174, { size = 34, align = "center" })
        z[#z + 1] = { x = x, y = 150, w = w, h = 90, filter = t }
        x = x + w + 18
    end
    for _, b in ipairs(c.books) do
        if c.filter == "All" or (c.filter == "PDF" and b.ext == "pdf") or (c.filter == other and b.sindhi) or (c.filter == "Opened" and b.opened) then list[#list + 1] = b end
    end
    local pages = math.max(1, math.ceil(#list / Pages.per_page))
    c.page = math.max(1, math.min(c.page, pages)); c.pages = pages
    p:text(#list .. (#list == 1 and " book" or " books"), 1008, 84, { size = 32, grey = 60, align = "right" })
    for i = 1, Pages.per_page do
        local b = list[(c.page - 1) * Pages.per_page + i]
        if b then
            local bx, by = 64 + (i - 1) % 3 * 327, 252 + math.floor((i - 1) / 3) * 336
            local w = b.cover and p:picture(b.cover, bx, by, 290, 262, { center = true, bottom = true })
            if not w then T.cover(p, b, bx + 58, by, 174, 262) end
            p:rect(bx, by + 264, 290, 5, 170)
            p:text(b.title, bx + 145, by + 274, { size = b.sindhi and 36 or 28, align = "center", width = 300 })
            z[#z + 1] = { x = bx, y = by, w = 290, h = 325, book = b }
        end
    end
    if #list == 0 then p:text(c.filter == "Opened" and "Books you open from BookDay appear here" or "No books here yet", 536, 640, { size = 44, align = "center", grey = 60 }) end
    Pages.turner(p, c, z)
    return nav(p, z, "Books")
end

function Pages.turner(p, c, z)
    if (c.pages or 1) < 2 then return end
    p:text("Page " .. c.page .. " of " .. c.pages, 536, 1268, { size = 30, align = "center", grey = 60 })
    if c.page > 1 then p:text("Back", 64, 1262, { size = 36, bold = true }); z[#z + 1] = { x = 40, y = 1246, w = 240, h = 70, turn = -1 } end
    if c.page < c.pages then p:text("Next", 1008, 1262, { size = 36, bold = true, align = "right" }); z[#z + 1] = { x = 800, y = 1246, w = 240, h = 70, turn = 1 } end
end

function Pages.today(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text(T.day(c), 60, 40, { size = 116, bold = true })
    p:text(T.date(c), 64, 170, { size = 42 })
    if c.weather then
        p:text(T.deg(c, T.cur(c).temperature_2m), 1008, 40, { size = 116, bold = true, align = "right" })
        p:text(Scene.words(T.cur(c).weather_code), 1008, 170, { size = 42, align = "right" })
    end
    local z = {}
    if not c.sun then
        p:wrap("Set your city to see the weather, sunrise and sunset.", 64, 460, 900, { size = 52 })
        z[#z + 1] = { x = 0, y = 320, w = 1072, h = 500, go = "city" }
    elseif c.prayers then
        local d, m, y = Sky.hijri(c.t.year, c.t.month, c.t.day, c.set.hijri_shift)
        p:text(d .. " " .. m .. " " .. y, 64, 222, { size = 36, grey = 60 })
        local top, bottom, a, b = 330, 880, 5, 20.5
        local function Y(t) return top + (math.max(a, math.min(b, t)) - a) * (bottom - top) / (b - a) end
        p:rect(280, top, 6, bottom - top, 190); p:rect(278, top, 10, math.max(0, Y(c.hour) - top), 0)
        local coming, last = nextPrayer(c), 0
        for _, n in ipairs(NAMES) do
            local t = c.prayers[n[1]]
            if t then
                p:circle(283, Y(t), 16, 0, 6)
                local ly = math.max(Y(t), last + 62); last = ly
                local on = n[2] == coming and t > c.hour
                if on then p:rect(330, ly - 38, 678, 76, 232, 14) end
                p:text(T.clock(c, t), 244, ly - 26, { size = 44, bold = true, align = "right" })
                p:text(n[2], 360, ly - 24, { size = 42, bold = on })
                if on then p:text("in " .. T.span(t - c.hour), 980, ly - 18, { size = 34, align = "right" }) end
            end
        end
    else
        if not T.graph(p, c, 290) then p:text("The hourly weather appears here once loaded", 536, 430, { size = 40, align = "center", grey = 60 }) end
        p:line(64, 690, 944)
        p:svg('<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150" viewBox="0 0 150 150">' .. Scene.moon(75, 75, 68, c.moon) .. "</svg>", 64, 720, 150, 150)
        local name, lit = Sky.phase(c.moon)
        p:text(name, 246, 742, { size = 46, bold = true }); p:text(lit .. "% lit", 246, 804, { size = 38, grey = 60 })
        if c.sun.sunrise and c.sun.maghrib then
            p:text("Daylight", 1008, 742, { size = 36, grey = 60, align = "right" })
            p:text(T.span(c.sun.maghrib - c.sun.sunrise), 1008, 790, { size = 46, bold = true, align = "right" })
        end
    end
    if c.sun then
        p:text("Sunrise " .. T.clock(c, c.sun.sunrise), 64, 916, { size = 36, grey = 40 })
        p:text("Sunset " .. T.clock(c, c.sun.maghrib), 1008, 916, { size = 36, grey = 40, align = "right" })
    end
    if c.weather and c.weather.daily then T.week(p, c, 982) else
        p:rect(32, 982, 1008, 292, 243, 18)
        p:text("Tap here to load the weather", 536, 1106, { size = 42, align = "center" })
    end
    z[#z + 1] = { x = 32, y = 982, w = 1008, h = 300, go = "refresh" }
    return nav(p, z, "Today")
end

Pages.WAKE = { { 0, "Off" }, { 15, "15 min" }, { 30, "30 min" }, { 60, "1 hour" }, { 180, "3 hours" } }
function Pages.settings(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text("Settings", 64, 44, { size = 84, bold = true })
    local z, y, s = {}, 262, c.set
    for i, t in ipairs({ "Screens", "General", "Help" }) do
        local x = 64 + (i - 1) * 320
        p:rect(x, 160, 304, 72, c.tab == t and 220 or 255, 16); p:frame(x, 160, 304, 72, 3, 0, 16)
        p:text(t, x + 152, 174, { size = 38, bold = c.tab == t, align = "center" })
        z[#z + 1] = { x = x, y = 150, w = 304, h = 96, tab = t }
    end
    local function row(title, note, value, go, on)
        p:text(title, 64, y + 10, { size = 40 })
        p:text(note, 64, y + 58, { size = 28, grey = 60, width = 640 })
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
    if c.tab == "Screens" then
        local function name(id) return id == "mix" and "One each day" or id == "off" and "Off" or (Faces.by[id] or Faces.list[1]).name end
        local wake = "Off"
        for _, w in ipairs(Pages.WAKE) do if w[1] == (s.wake or 0) then wake = w[2] end end
        row("Screen saver", "Shown when the Kindle sleeps in BookDay", name(s.saver), "pick_saver")
        row("Dashboard", "Stays on, best on a charger", name(s.dash), "pick_dash")
        row("Open the dashboard", "Tap the screen to leave it", "Open", "dash")
        row("Refresh while asleep", "Keeps clocks right, uses more battery", wake, "wake")
        row("Try the screen saver", "See it without locking, tap to leave", "Show", "preview")
        row("Online time and weather", "Fetched by itself when Wi-Fi is on", nil, "online", s.online ~= false)
        row("Fetch now", c.weather_note, "Update", "refresh")
        row("Home picture", "Behind the clock on Home", (s.picture or "city"):gsub("^%l", string.upper), "picture")
    elseif c.tab == "General" then
        row("Without KOReader", "Test version: faster books, returns by itself", "Try it", "native")
        row("City", "Weather, sunrise and sunset", s.city or "Choose", "city")
        row("Temperature", "Also changes the wind speed", s.fahrenheit and "Fahrenheit" or "Celsius", "fahrenheit")
        row("Clock", "How times are written", s.h24 and "24-hour" or "12-hour", "h24")
        row("Prayer times", "Adds them to Home and Today", nil, "prayer", s.prayer == true)
        if s.prayer then
            row("Asr", "Later time or earlier time", s.asr == 1 and "Shafi" or "Hanafi", "asr")
            row("Hijri date", "Match your local moon sighting", (s.hijri_shift or 0) == 0 and "No change" or string.format("%+d day", s.hijri_shift), "hijri")
        end
        row("Open with KOReader", "BookDay appears first", nil, "autostart", s.autostart ~= false)
        row("New version", c.update_note or "You have BookDay " .. c.version, c.update_word or "Check", "update")
    elseif c.tab == "Help" then
        if c.has_previous then row("Previous version", "In case of a problem", "Go back", "goback") end
        row("Problem report", "What BookDay did last", "Open", "report")
        row("KOReader files", "The plain file list", "Open", "files")
    end
    return nav(p, z, "Settings")
end

local function picker(p, c, title, current, key, first)
    p:rect(0, 0, 1072, p.H, 255)
    p:text(title, 64, 44, { size = 72, bold = true })
    local all = { { id = "mix", name = "One each day", note = "A different screen daily" } }
    if first then table.insert(all, 1, first) end
    for _, f in ipairs(Faces.list) do all[#all + 1] = f end
    c.pages = math.ceil(#all / 6); c.page = math.max(1, math.min(c.page, c.pages))
    local z = {}
    for i = 1, 6 do
        local f = all[(c.page - 1) * 6 + i]
        if f then
            local x, y = 64 + (i - 1) % 3 * 327, 170 + math.floor((i - 1) / 3) * 540
            local thumb = HERE .. "thumbs/" .. f.id .. ".png"
            if f.id == current then p:rect(x - 12, y - 12, 314, 416, 0) ; p:rect(x - 3, y - 3, 296, 398, 255) end
            if lfs.attributes(thumb, "mode") == "file" then p:picture(thumb, x, y, 290, 392)
            else p:rect(x, y, 290, 392, 240); p:frame(x, y, 290, 392, 2, 0); p:text(f.id == "mix" and "1 2 3" or "Off", x + 145, y + 150, { size = 64, bold = true, align = "center", grey = 60 }) end
            p:text(f.name, x, y + 412, { size = 36, bold = true, width = 300 })
            p:text(f.id == current and "In use" or f.note, x, y + 458, { size = 25, grey = 60, width = 310 })
            z[#z + 1] = { x = x, y = y, w = 300, h = 500, set = key, value = f.id, face = f }
        end
    end
    Pages.turner(p, c, z)
    return nav(p, z, "Settings")
end
function Pages.pick_saver(p, c) return picker(p, c, "Screen saver", c.set.saver, "saver", { id = "off", name = "Off", note = "Use KOReader’s own" }) end
function Pages.pick_dash(p, c) return picker(p, c, "Dashboard", c.set.dash, "dash") end

local function face(p, c, id)
    local f = Faces.get(id, c)
    f.draw(p, c)
    return f
end
function Pages.dash(p, c) face(p, c, c.set.dash); return { { x = 0, y = 0, w = 1072, h = p.H, go = "home" } } end
function Pages.sleep(p, c)
    local f = face(p, c, c.set.saver)
    -- A sleeping screen is a still picture, so say when it was drawn if it is not going to be refreshed.
    if f.clock and (c.set.wake or 0) == 0 then
        p:rect(386, 6, 300, 38, 255, 19); p:text("Shown at " .. T.time(c), 536, 8, { size = 24, align = "center", grey = 60 })
    end
    return { { x = 0, y = 0, w = 1072, h = p.H, go = "settings" } }
end

function Pages.report(p, c)
    p:rect(0, 0, 1072, p.H, 255)
    p:text("Problem report", 64, 44, { size = 72, bold = true })
    p:text("BookDay " .. c.version .. ". Send a photo of this page if something goes wrong.", 64, 140, { size = 30, grey = 60, width = 944 })
    local lines, y = {}, 206
    for l in (c.report or "Nothing yet"):gmatch("[^\n]+") do lines[#lines + 1] = l end
    for i = math.max(1, #lines - 15), #lines do
        if y < 1240 then y = p:wrap(lines[i], 64, y, 944, { size = 27, height = 34, lines = 3 }) + 14 end
    end
    return nav(p, {}, "Settings")
end

return Pages
