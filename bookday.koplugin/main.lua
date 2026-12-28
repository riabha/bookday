--[[ BookDay: your books and your day. A KOReader add-on. ]]
local Blitbuffer = require("ffi/blitbuffer")
local DataStorage = require("datastorage")
local Device = require("device")
local Event = require("ui/event")
local Geom = require("ui/geometry")
local GestureRange = require("ui/gesturerange")
local InfoMessage = require("ui/widget/infomessage")
local InputContainer = require("ui/widget/container/inputcontainer")
local JSON = require("json")
local LuaSettings = require("luasettings")
local UIManager = require("ui/uimanager")
local WidgetContainer = require("ui/widget/container/widgetcontainer")
local lfs = require("libs/libkoreader-lfs")
local logger = require("logger")
local Library = require("bookday_library")
local Native = require("bookday_native")
local Net = require("bookday_net")
local Paint = require("bookday_paint")
local Pages = require("bookday_pages")
local Sky = require("bookday_sky")
local Text = require("bookday_text")
local Updater = require("bookday_updater")
local Screen = Device.screen

local ROOT = os.getenv("BOOKDAY_ROOT") or "/mnt/us"
local STORE = DataStorage:getSettingsDir() .. "/bookday"
local PLUGINS = "plugins"
local VERSION = dofile(PLUGINS .. "/bookday.koplugin/_meta.lua").version
if lfs.attributes(STORE, "mode") ~= "directory" then lfs.mkdir(STORE) end

-- One shared state, so it survives moving between books and pages.
local State = { filter = "All", page = 1, store = LuaSettings:open(STORE .. "/settings.lua") }

local function get(k, d) return State.store:readSetting(k, d) end
local function put(k, v) State.store:saveSetting(k, v); State.store:flush() end

local function readFile(name)
    local h = io.open(name, "r")
    if not h then return nil end
    local s = h:read("*a"); h:close()
    return s
end

-- The Kindle's own clock can be wrong, so BookDay remembers how far off it is.
local function utc()
    local fake = tonumber(os.getenv("BOOKDAY_NOW") or "")
    return fake or os.time() + (get("clock_offset") or 0)
end

local function localTime()
    local zone = get("zone")
    if zone then return os.date("!*t", utc() + zone * 3600) end
    return os.date("*t", utc())
end

local function loadWeather()
    if State.weather == nil then
        local s = readFile(STORE .. "/weather.json")
        local ok, d = pcall(JSON.decode, s or "")
        State.weather = ok and type(d) == "table" and d or false
    end
    local at = get("weather_time")
    if State.weather and at and utc() - at < 12 * 3600 and utc() >= at - 3600 then return State.weather end
end

local function loadBooks()
    if not State.books then
        local ok, names = pcall(dofile, STORE .. "/titles.lua")
        State.names = ok and names or nil
        State.books = Library.load(ROOT, State.names, STORE .. "/covers", get("opened", {}))
    end
    return State.books
end

local function context()
    local t = localTime()
    local c = { t = t, hour = t.hour + t.min / 60, utc = utc(), version = VERSION, filter = State.filter, page = State.page, tab = State.tab or "Screens", set = {
        city = get("city"), asr = get("asr"), hijri_shift = get("hijri_shift"), autostart = get("autostart"), prayer = get("prayer"), h24 = get("h24"),
        fahrenheit = get("fahrenheit"), wake = get("wake"), online = get("online"), picture = get("picture") or "city",
        saver = get("saver") or (get("sleep") == false and "off" or "mountains"), dash = get("dash") or "bigclock" } }
    c.yday = os.date("!*t", os.time{ year = t.year, month = t.month, day = t.day, hour = 12 }).yday
    local lat, lon, zone = get("lat"), get("lon"), get("zone")
    if lat and lon and zone then
        local function pr(d) return Sky.prayers(d.year, d.month, d.day, lat, lon, zone, get("asr") or 2) end
        c.sun = pr(t)
        c.prayers = get("prayer") and c.sun or nil
        c.tomorrow = pr(os.date("!*t", utc() + (zone + 24) * 3600))
    end
    c.moon = Sky.moon(t.year, t.month, t.day, t.hour - (zone or 0))
    c.weather = loadWeather()
    c.books = loadBooks()
    c.current = c.books[1]
    c.book_opened = c.current and c.current.opened ~= nil
    local wt = get("weather_time")
    if wt and c.weather then
        local w = os.date("!*t", wt + (zone or 0) * 3600)
        c.weather_at = Text.clock(c, w.hour + w.min / 60)
        c.weather_note = "Last fetched " .. c.weather_at .. ", from Open-Meteo"
    else
        c.weather_note = "Not fetched yet"
    end
    if State.update then
        c.update_note = State.update.is_new and (State.update.notes or "Ready to install") or "You have the latest version"
        c.update_word = State.update.is_new and "Install " .. State.update.version or "Check"
    end
    local own, native = readFile(STORE .. "/report.txt"), readFile(ROOT .. "/bookday/report.txt")
    c.report = (own or "") .. (native and "Without KOReader:\n" .. native or "")
    if c.report == "" then c.report = nil end
    c.has_previous = Updater.hasPrevious(STORE)
    local ok, bat = pcall(function() return Device:getPowerDevice():getCapacity() end)
    c.battery = ok and bat or nil
    return c
end

-- A short record of what happened, shown under Settings, Help, Problem report.
local function note(text)
    local lines = {}
    for l in (readFile(STORE .. "/report.txt") or ""):gmatch("[^\n]+") do lines[#lines + 1] = l end
    lines[#lines + 1] = os.date("!%H:%M:%S ", utc() + (get("zone") or 0) * 3600) .. tostring(text):gsub("%s+", " ")
    local h = io.open(STORE .. "/report.txt", "w")
    if h then h:write(table.concat(lines, "\n", math.max(1, #lines - 23)) .. "\n"); h:close() end
end

local function say(text, time) UIManager:show(InfoMessage:new{ text = text, timeout = time }) end

local View = InputContainer:extend{ name = "bookday_view", page = "home", covers_fullscreen = true }

function View:init()
    self.dimen = Geom:new{ x = 0, y = 0, w = Screen:getWidth(), h = Screen:getHeight() }
    self.ges_events = {
        Tap = { GestureRange:new{ ges = "tap", range = self.dimen } },
        Swipe = { GestureRange:new{ ges = "swipe", range = self.dimen } },
    }
    if Device:hasKeys() then self.key_events = { Close = { { "Back" } } } end
end

function View:paintTo(bb, x, y)
    local w, h = Screen:getWidth(), Screen:getHeight()
    if not self.canvas then
        local c = context()
        self.canvas = Blitbuffer.new(w, h, Blitbuffer.TYPE_BB8)
        self.canvas:fill(Blitbuffer.COLOR_WHITE)
        local p = Paint.new(self.canvas, w, h)
        local ok, zones = pcall(Pages[self.page], p, c)
        if not ok then
            logger.err("BookDay:", zones); note("page " .. self.page .. ": " .. tostring(zones))
            p:rect(0, 0, 1072, p.H, 255)
            p:wrap("This page had a problem. Tap to open the KOReader files.", 64, 400, 900, { size = 48 })
            zones = { { x = 0, y = 0, w = 1072, h = p.H, go = "files" } }
        end
        self.zones = zones
        State.page, State.pages = c.page, c.pages
    end
    bb:blitFrom(self.canvas, x, y, 0, 0, w, h)
end

function View:redraw(full)
    if self.canvas then self.canvas:free(); self.canvas = nil end
    self.zones = nil -- no taps until the new page is drawn
    UIManager:setDirty(self, full and "full" or "ui")
end

function View:go(page) if page ~= self.page then State.page = 1 end self.page = page; self:redraw(true); self:tick() end

-- Keeps the clock pages right.
function View:tick()
    if self.ticker then UIManager:unschedule(self.ticker); self.ticker = nil end
    if self.page == "home" or self.page == "dash" then
        self.ticker = function()
            self.ticks = (self.ticks or 0) + 1
            if self.page == "dash" and Device:isKindle() then os.execute("lipc-set-prop com.lab126.powerd -i touchScreenSaverTimeout 1 >/dev/null 2>&1") end
            if self.ticks % 5 == 0 and self.auto then self.auto(60) end
            self:redraw(self.ticks % 15 == 0); self:tick()
        end
        UIManager:scheduleIn(61 - localTime().sec, self.ticker)
    end
end

function View:onShow() self:tick(); UIManager:setDirty(self, "full") end

function View:onCloseWidget()
    if self.ticker then UIManager:unschedule(self.ticker) end
    if self.canvas then self.canvas:free(); self.canvas = nil end
    State.view = nil
end

function View:onClose() if self.page == "home" then return true end self:go("home"); return true end

function View:onSwipe(_, ges)
    if self.page == "books" or self.page:match("^pick_") then
        local d = ges.direction == "west" and 1 or ges.direction == "east" and -1 or 0
        if d ~= 0 then State.page = math.max(1, math.min(State.pages or 1, State.page + d)); self:redraw(true) end
    end
    return true
end

-- Closes KOReader. BookDay's own page has to go first, or KOReader stays half open.
function View:leave()
    note("closing KOReader")
    UIManager:close(self)
    UIManager:nextTick(function()
        UIManager:broadcastEvent(Event:new("Exit"))
        UIManager:scheduleIn(3, function() UIManager:quit() end) -- in case another window is still open
    end)
end

function View:openBook(b)
    note("tapped " .. b.title .. " (" .. b.ext .. ")")
    local opened = get("opened", {})
    opened[b.file] = utc(); put("opened", opened); State.books = nil
    if b.amazon and Device:isKindle() then
        Library.report = (STORE:sub(1, 1) == "/" and "" or lfs.currentdir() .. "/") .. STORE .. "/report.txt"
        if Library.openInAmazon(b.file) then
            say("Opening in the Kindle viewer…")
            UIManager:scheduleIn(0.5, function() self:leave() end)
        else
            say("The book could not be opened.")
        end
    elseif b.ext == "kfx" then
        say("This book opens in the Kindle viewer.")
    else
        UIManager:close(self)
        require("apps/reader/readerui"):showReader(b.file)
    end
end

-- Gets the time and weather. Returns true, or nil and the reason.
local function fetch()
    local data, time = Net.weather(get("lat"), get("lon"))
    if not data then return nil, time end
    if time then put("clock_offset", time - os.time()) end
    put("zone", (data.utc_offset_seconds or 0) / 3600)
    local h = io.open(STORE .. "/weather.json", "w")
    if h then h:write(JSON.encode(data)); h:close() end
    put("weather_time", utc()); State.weather = data
    return true
end

local function online()
    local N = require("ui/network/manager")
    return N:isWifiOn() and N:isConnected()
end

-- Only fetches by itself when allowed, connected, and the last answer is old enough.
local function fetchIfOld(minutes)
    if get("online") == false or not get("lat") or not online() then return false end
    local at = get("weather_time")
    if at and State.fetched and utc() - at < minutes * 60 and utc() >= at then return false end
    local ok = fetch()
    if ok then State.fetched = true end
    return ok
end

function View:refresh()
    if not get("lat") then return self:chooseCity() end
    require("ui/network/manager"):runWhenOnline(function()
        local note = InfoMessage:new{ text = "Getting the time and weather…" }
        UIManager:show(note); UIManager:forceRePaint()
        local ok, err = fetch()
        UIManager:close(note)
        if ok then State.fetched = true; self:redraw(true) else say("The weather could not be loaded.\n" .. tostring(err)) end
    end)
end

function View:chooseCity()
    local InputDialog = require("ui/widget/inputdialog")
    local ButtonDialog = require("ui/widget/buttondialog")
    local dialog
    local function search()
        local name = dialog:getInputText()
        UIManager:close(dialog)
        if name == "" then return end
        require("ui/network/manager"):runWhenOnline(function()
            local list, err = Net.cities(name)
            if not list then return say("The search did not work.\n" .. tostring(err)) end
            if #list == 0 then return say("No city found with that name.") end
            local pick, buttons = nil, {}
            for _, r in ipairs(list) do
                buttons[#buttons + 1] = { { text = r.name .. ", " .. (r.admin1 and r.admin1 .. ", " or "") .. (r.country or ""), callback = function()
                    UIManager:close(pick)
                    put("city", r.name); put("lat", r.latitude); put("lon", r.longitude)
                    self:refresh()
                end } }
            end
            pick = ButtonDialog:new{ title = "Choose your city", buttons = buttons }
            UIManager:show(pick)
        end)
    end
    dialog = InputDialog:new{ title = "Your city", input = get("city") or "", buttons = { {
        { text = "Cancel", id = "close", callback = function() UIManager:close(dialog) end },
        { text = "Search", is_enter_default = true, callback = search },
    } } }
    UIManager:show(dialog); dialog:onShowKeyboard()
end

function View:update()
    local ConfirmBox = require("ui/widget/confirmbox")
    if State.update and State.update.is_new then
        return UIManager:show(ConfirmBox:new{ text = "Install BookDay " .. State.update.version .. "?\n\n" .. (State.update.notes or ""), ok_text = "Install", ok_callback = function()
            require("ui/network/manager"):runWhenOnline(function()
                local ok, err = Updater.install(State.update, PLUGINS, STORE)
                if ok then UIManager:askForRestart("BookDay is updated. Restart KOReader to use it.") else say("Not installed. Nothing was changed.\n" .. tostring(err)) end
            end)
        end })
    end
    require("ui/network/manager"):runWhenOnline(function()
        local info, err = Updater.check(VERSION)
        if not info then return say("Could not check for a new version.\n" .. tostring(err)) end
        State.update = info; self:redraw()
        if not info.is_new then say("You have the latest version.", 3) end
    end)
end

-- Sets up and starts the BookDay that needs no KOReader. This one stays installed.
function View:native()
    local ConfirmBox = require("ui/widget/confirmbox")
    UIManager:show(ConfirmBox:new{ text = "Try BookDay without KOReader?\n\nKOReader will close, and the new page appears after about 20 seconds. From then on, the BookDay icon in your library opens it directly. You can remove KOReader from there.", ok_text = "Try it", ok_callback = function()
        local ok, err = Native.install(PLUGINS .. "/bookday.koplugin", ROOT, {
            books = loadBooks(), names = State.names, version = VERSION, city = get("city"), lat = get("lat"), lon = get("lon"),
            zone = get("zone"), offset = get("clock_offset"), h24 = get("h24"), fahrenheit = get("fahrenheit"),
            lock = function(name) local bb = State.drawSleep(); bb:writePNG(name); bb:free() end })
        if not ok then note("native: " .. tostring(err)); return say("The new version could not be set up.\n" .. tostring(err)) end
        note("native version set up")
        if Device:isKindle() then Native.launch(ROOT); self:leave() else say("Set up in " .. ROOT .. "/bookday") end
    end })
end

-- Saves a chosen screen. A clock on a sleeping screen stands still, so offer to refresh it.
function View:choose(z)
    put(z.set, z.value); self:redraw()
    if z.set == "saver" and z.face.clock and (get("wake") or 0) == 0 then
        local ButtonDialog = require("ui/widget/buttondialog")
        local ask
        local function button(text, minutes) return { { text = text, callback = function() put("wake", minutes); UIManager:close(ask); self:redraw() end } } end
        ask = ButtonDialog:new{ title = "This screen shows a clock. While asleep, how often should the Kindle wake to correct it and fetch the weather?",
            buttons = { button("Every 15 minutes (most battery)", 15), button("Every 30 minutes", 30), button("Every hour", 60), button("Never, let it stand still", 0) } }
        UIManager:show(ask)
    end
end

function View:onTap(_, ges)
    local s = Screen:getWidth() / 1072
    local x, y = ges.pos.x / s, ges.pos.y / s
    for _, z in ipairs(self.zones or {}) do
        if x >= z.x and x < z.x + z.w and y >= z.y and y < z.y + z.h then
            if z.book then self:openBook(z.book)
            elseif z.filter then State.filter, State.page = z.filter, 1; self:redraw(true)
            elseif z.turn then State.page = State.page + z.turn; self:redraw(true)
            elseif z.go == "city" then self:chooseCity()
            elseif z.go == "refresh" then self:refresh()
            elseif z.go == "update" then self:update()
            elseif z.tab then State.tab = z.tab; self:redraw()
            elseif z.set then self:choose(z)
            elseif z.go == "asr" then put("asr", get("asr") == 1 and 2 or 1); self:redraw()
            elseif z.go == "hijri" then local v = (get("hijri_shift") or 0) + 1; put("hijri_shift", v > 2 and -2 or v); self:redraw()
            elseif z.go == "fahrenheit" or z.go == "h24" or z.go == "prayer" then put(z.go, not get(z.go)); self:redraw()
            elseif z.go == "online" or z.go == "autostart" then put(z.go, get(z.go) == false); self:redraw()
            elseif z.go == "picture" then
                local after = { city = "mountains", mountains = "river", river = "city" }
                put("picture", after[get("picture") or "city"]); self:redraw()
            elseif z.go == "wake" then
                local i = 1
                for n, w in ipairs(Pages.WAKE) do if w[1] == (get("wake") or 0) then i = n end end
                put("wake", Pages.WAKE[i % #Pages.WAKE + 1][1]); self:redraw()
            elseif z.go == "files" then State.files = true; UIManager:close(self)
            elseif z.go == "kindle" then self:leave()
            elseif z.go == "native" then self:native()
            elseif z.go == "preview" then self:go("sleep")
            elseif z.go == "goback" then
                if Updater.goBack(PLUGINS, STORE) then UIManager:askForRestart("The previous version is back. Restart KOReader to use it.") end
            else self:go(z.go) end
            return true
        end
    end
    return true
end

local BookDay = WidgetContainer:extend{ name = "bookday", is_doc_only = false }

function BookDay:show(page)
    if State.view then State.view:go(page or "home"); return end
    State.files = false
    State.view = View:new{ page = page or "home" }
    State.view.auto = fetchIfOld
    UIManager:show(State.view)
    UIManager:scheduleIn(1.5, function() if State.view and fetchIfOld(60) then State.view:redraw(true) end end)
end

-- Draws the chosen screen for sleeping. Returns the drawing, w and h.
local function drawSleep()
    local w, h = Screen:getWidth(), Screen:getHeight()
    if w > h then w, h = h, w end
    local bb = Blitbuffer.new(w, h, Blitbuffer.TYPE_BB8)
    bb:fill(Blitbuffer.COLOR_WHITE)
    Pages.sleep(Paint.new(bb, w, h), context())
    return bb, w, h
end
State.drawSleep = drawSleep

local wake = {}
function wake.stop()
    if wake.set and Device.wakeup_mgr then Device.wakeup_mgr:removeTasks(nil, wake.run) end
    wake.set = false
end
function wake.start()
    wake.stop()
    local minutes = get("wake") or 0
    if minutes <= 0 or not Device.wakeup_mgr then return end
    local ok, bat = pcall(function() return Device:getPowerDevice():getCapacity() end)
    if ok and bat and bat > 0 and bat < 15 then return end -- save the last of the battery
    Device.wakeup_mgr:addTask(minutes * 60, wake.run)
    wake.set = true
end
local function repaintSleep()
    if not Device.screen_saver_mode then return end
    local ok, err = pcall(function()
        local bb, w, h = drawSleep()
        Screen.bb:blitFrom(bb, 0, 0, 0, 0, w, h); bb:free()
        Screen:refreshFull(0, 0, w, h)
    end)
    note(ok and "refreshed while asleep" or "refresh failed: " .. tostring(err))
    if not ok then logger.err("BookDay refresh:", err) end
end
wake.run = function()
    wake.set = false
    repaintSleep()
    -- Give Wi-Fi a moment to come back, then correct the time and weather.
    UIManager:scheduleIn(12, function() if Device.screen_saver_mode and fetchIfOld(55) then repaintSleep() end end)
    UIManager:nextTick(function() if Device.screen_saver_mode then wake.start() end end)
end

-- Draws the chosen screen to a picture just before the Kindle sleeps.
local function patchSleep()
    local Saver = require("ui/screensaver")
    if Saver.bookday then return end
    Saver.bookday = true
    local setup = Saver.setup
    Saver.setup = function(self, event, message)
        setup(self, event, message)
        if (get("saver") or (get("sleep") == false and "off")) == "off" or event or not self.ui then return end
        local ok, err = pcall(function()
            local bb = drawSleep()
            self.screensaver_type, self.image_file, self.image = "cover", nil, bb -- KOReader frees it after use
        end)
        if not ok then logger.err("BookDay sleep screen:", err); note("sleep screen: " .. tostring(err)); return end
        note("sleep screen ready: " .. (get("saver") or "mountains"))
        self.screensaver_background, self.show_message, self.overlay_message = "white", false, nil
        wake.start()
    end
end

function BookDay:init()
    self.ui.menu:registerToMainMenu(self)
    patchSleep()
    if not self.ui.document and get("autostart") ~= false and not State.files then
        UIManager:nextTick(function() self:show() end)
    end
end

function BookDay:addToMainMenu(items)
    items.bookday = { text = "BookDay", sorting_hint = "tools", callback = function() State.files = false; self:show() end }
end

function BookDay:onSuspend()
    if Device.supportsScreensaver and not Device:supportsScreensaver() then
        note("locked, but this Kindle has Amazon’s lock screen ads, so Amazon draws the lock screen")
    end
end

function BookDay:onResume()
    wake.stop()
    if State.view then State.view:redraw(true); State.view:tick() end
end

return BookDay
