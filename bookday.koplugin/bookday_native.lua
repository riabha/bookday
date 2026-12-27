-- Prepares the BookDay that runs directly on the Kindle, without KOReader.
local lfs = require("libs/libkoreader-lfs")
local Native = {}

local function copy(from, to)
    local a = io.open(from, "rb")
    if not a then return nil, "missing " .. from end
    local data = a:read("*a"); a:close()
    local b = io.open(to, "wb")
    if not b then return nil, "cannot write " .. to end
    local ok = b:write(data); b:close()
    if not ok then return nil, "no space for " .. to end
    return true
end

local function write(name, text)
    local h = io.open(name, "w")
    if not h then error("cannot write " .. name) end
    h:write(text); h:close()
end

local function escape(path) return (path:gsub("[^%w%-%._~/]", function(c) return string.format("%%%02X", c:byte()) end)) end

-- KOReader may give a path that starts from its own folder. The page needs the whole path.
local function whole(path) return path:sub(1, 1) == "/" and path or lfs.currentdir() .. "/" .. path:gsub("^%./", "") end

local function js(v)
    if type(v) == "string" then
        return '"' .. v:gsub('[%c"\\<]', function(c) return string.format("\\u%04x", c:byte()) end) .. '"'
    end
    return tostring(v)
end

-- from: the plugin folder. root: storage root. info: books, uri, city, lat, lon, zone, offset, h24, fahrenheit, version, lock.
function Native.install(from, root, info)
    local to = root .. "/bookday"
    return pcall(function()
        lfs.mkdir(to); lfs.mkdir(to .. "/app")
        for _, n in ipairs({ "start.sh", "remove.sh", "bookdayd", "app/index.html", "app/style.css", "app/app.js", "app/config.xml" }) do
            assert(copy(from .. "/native/" .. n, to .. "/" .. n))
        end
        for _, n in ipairs({ "BookDaySerif-Regular.ttf", "BookDaySerif-Bold.ttf" }) do assert(copy(from .. "/fonts/" .. n, to .. "/app/" .. n)) end
        copy("fbink", to .. "/fbink") -- draws the lock picture. Comes with KOReader.
        write(to .. "/version.txt", info.version .. "\n")
        local lines, list = {}, {}
        for _, b in ipairs(info.books) do
            if b.amazon and not b.file:find("[\r\n]") then
                local n, uri = #lines + 1, info.uri(b.file)
                lines[n] = uri
                list[n] = string.format('{"n":%d,"title":%s,"uri":%s%s}', n, js(b.title), js(uri), b.cover and ',"cover":' .. js("file://" .. escape(whole(b.cover))) or "")
            end
        end
        write(to .. "/books.txt", table.concat(lines, "\n") .. "\n")
        local d = { '"version":' .. js(info.version), '"offset":' .. js(info.offset or 0), '"zone":' .. js(info.zone or 0), '"h24":' .. js(info.h24 == true), '"fahrenheit":' .. js(info.fahrenheit == true) }
        if info.lat and info.lon then d[#d + 1] = '"lat":' .. js(info.lat); d[#d + 1] = '"lon":' .. js(info.lon); d[#d + 1] = '"city":' .. js(info.city or "") end
        d[#d + 1] = '"books":[\n' .. table.concat(list, ",\n") .. "]"
        write(to .. "/app/data.js", "window.BOOKDAY = {" .. table.concat(d, ",") .. "};\n")
        info.lock(to .. "/lock.png")
        assert(copy(from .. "/native/launcher.sh", root .. "/documents/BookDayTest.sh"))
    end)
end

-- Waits until KOReader has closed and the Kindle is back, then starts BookDay on its own.
function Native.launch(root)
    local h = io.open("/tmp/bookday-native.sh", "w")
    if not h then return false end
    h:write([[#!/bin/sh
n=0
while [ $n -lt 40 ] && { pidof reader.lua >/dev/null 2>&1 || [ -e /var/tmp/koreader.sh ]; }; do sleep 1; n=$((n + 1)); done
sleep 5
exec sh ]] .. root .. [[/bookday/start.sh
]])
    h:close()
    os.execute("nohup setsid sh /tmp/bookday-native.sh >/dev/null 2>&1 &")
    return true
end

return Native
