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
local Net = require("bookday_net")
local Paint = require("bookday_paint")
local Pages = require("bookday_pages")
local Sky = require("bookday_sky")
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
        State.books = Library.load(ROOT, ok and names or nil, STORE .. "/covers", get("opened", {}))
    end
    return State.books
end

local function context()
    local t = localTime()
    local c = { t = t, hour = t.hour + t.min / 60, version = VERSION, filter = State.filter, page = State.page,
        set = { city = get("city"), asr = get("asr"), hijri_shift = get("hijri_shift"), sleep = get("sleep"), autostart = get("autostart") } }
    local lat, lon, zone = get("lat"), get("lon"), get("zone")
    if lat and lon and zone then
        local function pr(d) return Sky.prayers(d.year, d.month, d.day, lat, lon, zone, get("asr") or 2) end
        c.prayers = pr(t)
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
        c.weather_note = "Last updated " .. Sky.clock(w.hour + w.min / 60)
    else
        c.weather_note = "Not loaded yet"
    end
    if State.update then
        c.update_note = State.update.is_new and (State.update.notes or "Ready to install") or "You have the latest version"
        c.update_word = State.update.is_new and "Install " .. State.update.version or "Check"
    end
    c.has_previous = Updater.hasPrevious(STORE)
    local ok, bat = pcall(function() return Device:getPowerDevice():getCapacity() end)
    c.battery = ok and bat or nil
    return c
end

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
            logger.err("BookDay:", zones)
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

function View:go(page) self.page = page; self:redraw(true); self:tick() end

-- Keeps the clock pages right.
function View:tick()
    if self.ticker then UIManager:unschedule(self.ticker); self.ticker = nil end
    if self.page == "home" or self.page == "clock" then
        self.ticker = function()
            self.ticks = (self.ticks or 0) + 1
            if self.page == "clock" and Device:isKindle() then os.execute("lipc-set-prop com.lab126.powerd -i touchScreenSaverTimeout 1 >/dev/null 2>&1") end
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
    if self.page == "books" then
        local d = ges.direction == "west" and 1 or ges.direction == "east" and -1 or 0
        if d ~= 0 then State.page = math.max(1, math.min(State.pages or 1, State.page + d)); self:redraw(true) end
    end
    return true
end

local function say(text, time) UIManager:show(InfoMessage:new{ text = text, timeout = time }) end

function View:openBook(b)
    local opened = get("opened", {})
    opened[b.file] = utc(); put("opened", opened); State.books = nil
    if b.amazon and Device:isKindle() then
        if Library.openInAmazon(b.file) then
            say("Opening in the Kindle viewer…")
            UIManager:scheduleIn(0.5, function() UIManager:broadcastEvent(Event:new("Exit")) end)
        end
    elseif b.ext == "kfx" then
        say("This book opens in the Kindle viewer.")
    else
        UIManager:close(self)
        require("apps/reader/readerui"):showReader(b.file)
    end
end

function View:refresh(quiet)
    if not get("lat") then return self:chooseCity() end
    require("ui/network/manager"):runWhenOnline(function()
        local note
        if not quiet then note = InfoMessage:new{ text = "Loading the weather…" }; UIManager:show(note); UIManager:forceRePaint() end
        local data, time = Net.weather(get("lat"), get("lon"))
        if note then UIManager:close(note) end
        if data then
            if time then put("clock_offset", time - os.time()) end
            put("zone", (data.utc_offset_seconds or 0) / 3600)
            local h = io.open(STORE .. "/weather.json", "w")
            if h then h:write(JSON.encode(data)); h:close() end
            put("weather_time", utc()); State.weather = data
            self:redraw(true)
        elseif not quiet then
            say("The weather could not be loaded.\n" .. tostring(time))
        end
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
            elseif z.go == "asr" then put("asr", get("asr") == 1 and 2 or 1); self:redraw()
            elseif z.go == "hijri" then local v = (get("hijri_shift") or 0) + 1; put("hijri_shift", v > 2 and -2 or v); self:redraw()
            elseif z.go == "sleep" or z.go == "autostart" then put(z.go, get(z.go) == false); self:redraw()
            elseif z.go == "files" then State.files = true; UIManager:close(self)
            elseif z.go == "kindle" then UIManager:broadcastEvent(Event:new("Exit"))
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
    UIManager:show(State.view)
    if get("lat") and not loadWeather() then
        local NetworkMgr = require("ui/network/manager")
        if NetworkMgr:isWifiOn() and NetworkMgr:isConnected() then
            UIManager:scheduleIn(1, function() if State.view then State.view:refresh(true) end end)
        end
    end
end

-- Draws the river to a picture just before the Kindle sleeps.
local function patchSleep()
    local Saver = require("ui/screensaver")
    if Saver.bookday then return end
    Saver.bookday = true
    local setup = Saver.setup
    Saver.setup = function(self, event, message)
        setup(self, event, message)
        if get("sleep") == false or event or not self.ui then return end
        local ok, err = pcall(function()
            local w, h = Screen:getWidth(), Screen:getHeight()
            if w > h then w, h = h, w end
            local bb = Blitbuffer.new(w, h, Blitbuffer.TYPE_BB8)
            bb:fill(Blitbuffer.COLOR_WHITE)
            Pages.sleep(Paint.new(bb, w, h), context())
            bb:writePNG(STORE .. "/sleep.png"); bb:free()
        end)
        if not ok then logger.err("BookDay sleep screen:", err); return end
        self.screensaver_type, self.image_file, self.image = "random_image", STORE .. "/sleep.png", nil
        self.screensaver_background, self.show_message, self.overlay_message = "white", false, nil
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

function BookDay:onResume()
    if State.view then State.view:redraw(true); State.view:tick() end
end

return BookDay
