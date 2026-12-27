-- Checks GitHub for a new version. Installs only when the person taps Install.
local JSON = require("json")
local lfs = require("libs/libkoreader-lfs")
local Net = require("bookday_net")
local Updater = { base = "https://raw.githubusercontent.com/riabha/bookday/main/release/" }

local function newer(a, b)
    local x, y = {}, {}
    for n in a:gmatch("%d+") do x[#x + 1] = tonumber(n) end
    for n in b:gmatch("%d+") do y[#y + 1] = tonumber(n) end
    for i = 1, 3 do
        if (x[i] or 0) ~= (y[i] or 0) then return (x[i] or 0) > (y[i] or 0) end
    end
    return false
end
Updater.newer = newer

function Updater.check(current)
    local body, err = Net.get(Updater.base .. "version.json")
    if not body then return nil, err end
    local ok, info = pcall(JSON.decode, body)
    if not ok or type(info.version) ~= "string" or type(info.sha256) ~= "string" then return nil, "unreadable answer" end
    info.is_new = newer(info.version, current)
    return info
end

local function rmtree(path)
    if lfs.attributes(path, "mode") ~= "directory" then return end
    for n in lfs.dir(path) do
        if n ~= "." and n ~= ".." then
            local p = path .. "/" .. n
            if lfs.attributes(p, "mode") == "directory" then rmtree(p) else os.remove(p) end
        end
    end
    lfs.rmdir(path)
end

-- Unpacks beside the running copy, then swaps. The old copy is kept in store/previous.
function Updater.unpack(zip, sha, plugins, store)
    local h = io.open(zip, "rb")
    if not h then return nil, "download missing" end
    local data = h:read("*a"); h:close()
    if require("ffi/sha2").sha256(data) ~= sha:lower() then return nil, "the download is damaged" end
    local new = store .. "/new"
    rmtree(new); lfs.mkdir(new)
    local arc = require("ffi/archiver").Reader:new()
    if not arc:open(zip) then return nil, "cannot open the download" end
    local count = 0
    for e in arc:iterate() do
        local p = e.path
        if p:sub(1, 17) ~= "bookday.koplugin/" or p:find("%.%.") then arc:close(); rmtree(new); return nil, "unexpected file" end
        local dir = new
        for part in p:gmatch("([^/]+)/") do dir = dir .. "/" .. part; lfs.mkdir(dir) end
        if e.mode == "file" then
            if not arc:extractToPath(e.path, new .. "/" .. p) then arc:close(); rmtree(new); return nil, "cannot unpack" end
            count = count + 1
        end
    end
    arc:close()
    if count == 0 or not loadfile(new .. "/bookday.koplugin/main.lua") then rmtree(new); return nil, "the new version is incomplete" end
    rmtree(store .. "/previous")
    if not os.rename(plugins .. "/bookday.koplugin", store .. "/previous") then return nil, "cannot replace the old version" end
    if not os.rename(new .. "/bookday.koplugin", plugins .. "/bookday.koplugin") then
        os.rename(store .. "/previous", plugins .. "/bookday.koplugin")
        return nil, "cannot place the new version"
    end
    rmtree(new)
    return true
end

function Updater.install(info, plugins, store)
    local zip = store .. "/update.zip"
    local ok, err = Net.get(Updater.base .. "bookday.zip", zip)
    if not ok then return nil, err end
    local done, why = Updater.unpack(zip, info.sha256, plugins, store)
    os.remove(zip)
    return done, why
end

function Updater.hasPrevious(store) return lfs.attributes(store .. "/previous/main.lua", "mode") == "file" end

function Updater.goBack(plugins, store)
    local a, b, t = plugins .. "/bookday.koplugin", store .. "/previous", store .. "/swap"
    return os.rename(a, t) and os.rename(b, a) and os.rename(t, b)
end

return Updater
