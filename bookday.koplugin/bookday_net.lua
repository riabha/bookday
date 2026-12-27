-- Weather, city search and downloads. Only runs when asked, and only over Wi-Fi.
local JSON = require("json")
local http = require("socket.http")
local ltn12 = require("ltn12")
local socketutil = require("socketutil")
local Sky = require("bookday_sky")
local Net = {}

function Net.get(url, file)
    local body, sink = {}, nil
    socketutil:set_timeout(10, file and 90 or 20)
    if file then
        local h = io.open(file, "wb")
        if not h then return nil, "cannot write" end
        sink = ltn12.sink.file(h)
    else
        sink = ltn12.sink.table(body)
    end
    local ok, code, headers = pcall(function()
        local _, c, h = http.request{ url = url, sink = sink, headers = { ["User-Agent"] = "BookDay" } }
        return c, h
    end)
    socketutil:reset_timeout()
    if not ok or code ~= 200 then return nil, tostring(code) end
    return file or table.concat(body), headers
end

local MON = { Jan = 1, Feb = 2, Mar = 3, Apr = 4, May = 5, Jun = 6, Jul = 7, Aug = 8, Sep = 9, Oct = 10, Nov = 11, Dec = 12 }
-- Real time in seconds since 1970, from a web server's Date line.
function Net.serverTime(headers)
    local d, m, y, H, M, S = ((headers or {}).date or ""):match("(%d+) (%a+) (%d+) (%d+):(%d+):(%d+)")
    if not d or not MON[m] then return nil end
    local jd = Sky.julian(tonumber(y), MON[m], tonumber(d)) - 2440587.5
    return math.floor(jd * 86400 + 0.5) + H * 3600 + M * 60 + S
end

function Net.weather(lat, lon)
    local url = string.format("https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f", lat, lon)
        .. "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m"
        .. "&hourly=temperature_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
        .. "&timezone=auto&forecast_days=6"
    local body, headers = Net.get(url)
    if not body then return nil, headers end
    local ok, data = pcall(JSON.decode, body)
    if not ok or not data.current then return nil, "unreadable answer" end
    return data, Net.serverTime(headers)
end

function Net.cities(name)
    local q = name:gsub("[^%w]", function(c) return string.format("%%%02X", c:byte()) end)
    local body, err = Net.get("https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&name=" .. q)
    if not body then return nil, err end
    local ok, data = pcall(JSON.decode, body)
    return ok and data.results or {}
end

return Net
