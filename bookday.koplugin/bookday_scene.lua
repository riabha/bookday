-- Builds the river picture as SVG, for any time of day and weather.
local Scene = {}
local f = string.format
local W = 1072

local function palm(x, y, h, lean, c)
    local tx, ty = x + lean, y - h
    local s = { f('<path d="M%.0f %.0fQ%.0f %.0f %.0f %.0fL%.0f %.0fQ%.0f %.0f %.0f %.0fZ" fill="%s"/>',
        x - h * .022, y, x + lean * .2, y - h * .55, tx - 3, ty, tx + 4, ty, x + lean * .3 + h * .03, y - h * .5, x + h * .022, y, c) }
    for _, a in ipairs({ -168, -145, -115, -78, -48, -20, 8, 172, 178 }) do
        local r, L = math.rad(a), h * .4
        local ex, ey = tx + math.cos(r) * L, ty + math.sin(r) * L * .62 + L * .32
        local qx, qy = tx + math.cos(r) * L * .55, ty + math.sin(r) * L * .8 - L * .12
        s[#s + 1] = f('<path d="M%.0f %.0fQ%.0f %.0f %.0f %.0fQ%.0f %.0f %.0f %.0fZ" fill="%s"/>',
            tx, ty, qx, qy - h * .035, ex, ey, qx, qy + h * .05, tx, ty, c)
    end
    return table.concat(s)
end

local function boat(x, y, k, c)
    return f('<g transform="translate(%d %d) scale(%.2f)">', x, y, k)
        .. f('<path d="M-110 -14Q0 22 110 -22Q84 26 40 28H-46Q-88 24 -110 -14Z" fill="%s"/>', c)
        .. f('<path d="M-2 4V-190" stroke="%s" stroke-width="7" fill="none"/>', c)
        .. f('<path d="M4 -186Q104 -100 92 -26Q50 -10 4 -18Z" fill="#fff" stroke="%s" stroke-width="5"/>', c)
        .. f('<path d="M-66 0q-4 -46 12 -52q18 6 14 54z" fill="%s"/><circle cx="-54" cy="-64" r="12" fill="%s"/></g>', c, c)
end

local function sun(x, y, r)
    local s = { f('<circle cx="%.0f" cy="%.0f" r="%d" fill="#fff" stroke="#000" stroke-width="7"/>', x, y, r) }
    for i = 0, 7 do
        local a = i * math.pi / 4
        s[#s + 1] = f('<line x1="%.0f" y1="%.0f" x2="%.0f" y2="%.0f" stroke="#000" stroke-width="7" stroke-linecap="round"/>',
            x + math.cos(a) * r * 1.4, y + math.sin(a) * r * 1.4, x + math.cos(a) * r * 1.85, y + math.sin(a) * r * 1.85)
    end
    return table.concat(s)
end

local function cloud(x, y, k, fill)
    return f('<path transform="translate(%d %d) scale(%.2f)" d="M58 150h84a30 30 0 0 0 4-60 44 44 0 0 0-84-12 36 36 0 0 0-4 72z" fill="%s" stroke="#777" stroke-width="5"/>', x, y, k, fill)
end

-- Lit part of the moon. age is days since new moon.
function Scene.moon(x, y, r, age)
    local p = age / 29.530588853
    local k = math.cos(2 * math.pi * p) -- 1 new, -1 full
    local wax = p < .5
    local s = f('<circle cx="%d" cy="%d" r="%d" fill="#bbb" stroke="#888" stroke-width="3"/>', x, y, r)
    local outer = wax and 1 or 0
    local inner
    if wax then inner = k > 0 and 0 or 1 else inner = k > 0 and 1 or 0 end
    s = s .. f('<path d="M%d %dA%d %d 0 0 %d %d %dA%.1f %d 0 0 %d %d %dZ" fill="#fff"/>',
        x, y - r, r, r, outer, x, y + r, math.max(math.abs(k) * r, .5), r, inner, x, y - r)
    if k < -.3 then
        local m = wax and 1 or -1
        s = s .. f('<circle cx="%.0f" cy="%.0f" r="%.0f" fill="#ddd"/><circle cx="%.0f" cy="%.0f" r="%.0f" fill="#ddd"/>',
            x + m * r * .4, y - r * .3, r * .17, x - m * r * .05, y + r * .3, r * .24)
    end
    return s
end

-- o: h, hz (horizon), arc (height), now, rise, set (hours), dots {hours}, night, age, wx (weather code), boat {x,y,k}, palms
function Scene.svg(o)
    local s = { f('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">', W, o.h, W, o.h) }
    local function add(...) s[#s + 1] = f(...) end
    local hz, night = o.hz, o.night
    local sky, far, mid, wat = "#ffffff", "#eeeeee", "#dddddd", "#eeeeee"
    if night then sky, far, mid, wat = "#e2e2e2", "#cccccc", "#bbbbbb", "#eeeeee" end
    add('<rect width="%d" height="%d" fill="%s"/>', W, o.h, sky)
    local seed = 7
    local function rnd(a, b) seed = (seed * 16807) % 2147483647; return a + seed % (b - a + 1) end
    local mo = o.moon or { 800, hz - 380, 112 }
    local mx, my, mr = mo[1], mo[2], mo[3]
    if night then
        for _ = 1, 60 do
            local x, y = rnd(20, W - 20), rnd(20, hz - 120)
            if y > (o.stars or 0) and (x > 700 or y > 470 or o.stars) and (x - mx) ^ 2 + (y - my) ^ 2 > (mr + 35) ^ 2 then
                add('<circle cx="%d" cy="%d" r="%d" fill="#fff"/>', x, y, rnd(2, 5))
            end
        end
        s[#s + 1] = Scene.moon(mx, my, mr, o.age or 14)
    end
    if (o.style or "river") == "river" then
    add('<path d="M0 %dQ160 %d 330 %dQ500 %d 690 %dQ880 %d %d %dV%dH0Z" fill="%s"/>', hz - 60, hz - 140, hz - 70, hz - 10, hz - 90, hz - 160, W, hz - 60, hz + 4, far)
    add('<path d="M0 %dQ220 %d 470 %dQ760 %d %d %dV%dH0Z" fill="%s"/>', hz - 20, hz - 74, hz - 22, hz + 20, W, hz - 34, hz + 4, mid)
    end
    local gx = mx
    local function at(t)
        local p = math.max(0, math.min(1, (t - o.rise) / (o.set - o.rise)))
        return 110 + p * (W - 220), hz - 40 - o.arc * math.sin(math.pi * p)
    end
    if not night then
        for i = 0, 60 do -- dotted path, drawn as dots so every renderer agrees
            local x, y = at(o.rise + i * (o.set - o.rise) / 60)
            add('<circle cx="%.0f" cy="%.0f" r="3" fill="#000"/>', x, y)
        end
        for _, t in ipairs(o.dots or {}) do
            local x, y = at(t)
            add('<circle cx="%.0f" cy="%.0f" r="12" fill="#000"/>', x, y)
        end
        local x, y = at(o.now)
        gx = x
        s[#s + 1] = sun(x, y, 46)
        local wx = o.wx or 0
        if wx >= 2 then s[#s + 1] = cloud(math.floor(x) - 60, math.floor(y) - 60, 1, "#fff") end
        if wx >= 3 then s[#s + 1] = cloud(560, hz - o.arc - 60, 1.3, "#eee") end
    end
    local tall = o.k or 1
    if o.style == "mountains" then
        local a, b, g, e = "#d0d0d0", "#a8a8a8", "#e6e6e6", "#999999"
        if night then a, b, g, e = "#b0b0b0", "#8a8a8a", "#d8d8d8", "#808080" end
        local function y(v) return math.floor(hz - v * tall) end
        local ridge = string.format("M-40 %dL200 %d 300 %d 470 %d 640 %d 820 %d 960 %d 1120 %d", hz, y(250), y(170), y(330), y(150), y(270), y(190), y(60))
        add('<path d="%sV%dH-40Z" fill="%s"/>', ridge, hz + 4, a)
        -- Snow follows the slopes, so it always stays on the mountain.
        for _, m in ipairs({ { 200, 250, 240 / 250, 100 / 80 }, { 470, 330, 170 / 160, 170 / 180 }, { 820, 270, 180 / 120, 140 / 80 } }) do
            local x, t, l, r2 = m[1], m[2], m[3], m[4]
            add('<path d="M%d %dL%.0f %d %.0f %d %.0f %d %.0f %d %.0f %dZ" fill="#fff"/>', x, y(t), x - 64 * l, y(t - 64), x - 26 * l, y(t - 50), x, y(t - 76), x + 24 * r2, y(t - 48), x + 56 * r2, y(t - 56))
        end
        add('<path d="%s" fill="none" stroke="%s" stroke-width="4" stroke-linejoin="round"/>', ridge, e)
        add('<path d="M-20 %dQ260 %d 520 %dQ800 %d 1100 %dV%dH-20Z" fill="%s"/>', hz - 30, hz - 120, hz - 24, hz + 40, hz - 80, hz + 4, b)
        add('<rect x="0" y="%d" width="%d" height="%d" fill="%s"/>', hz, W, o.h - hz, g)
        for i = 1, 16 do
            local x = (i * 197) % 1060 + rnd(-20, 20); local h = rnd(70, 130); local y = hz + rnd(4, 46)
            if x < 330 or x > 700 then
                add('<path d="M%d %dL%d %dH%dZM%d %dL%d %dH%dZ" fill="%s"/>', x, y - h, x + h * .3, y - h * .42, x - h * .3, x, y - h * .66, x + h * .38, y, x - h * .38, night and "#555" or "#666")
            end
        end
    elseif o.style == "city" then
        local a, b, g = "#d2d2d2", "#777777", "#ececec"
        if night then a, b, g = "#b4b4b4", "#666666", "#dcdcdc" end
        local x = -10
        while x < W do local w, h = rnd(60, 120), math.floor(rnd(110, 300) * tall); add('<rect x="%d" y="%d" width="%d" height="%d" fill="%s"/>', x, hz - h, w, h, a); x = x + w end
        x = -20
        while x < W do
            local w, h = rnd(80, 150), math.floor(rnd(70, 220) * tall)
            local roof = rnd(1, 4)
            add('<rect x="%d" y="%d" width="%d" height="%d" fill="%s"/>', x, hz - h, w, h + 2, b)
            if roof == 1 then add('<path d="M%d %dL%d %d %d %dZ" fill="%s"/>', x, hz - h, x + w / 2, hz - h - 46, x + w, hz - h, b)
            elseif roof == 2 then add('<rect x="%d" y="%d" width="8" height="60" fill="%s"/>', x + w / 2, hz - h - 58, b) end
            for wy = hz - h + 18, hz - 26, 30 do
                for wx = x + 14, x + w - 24, 26 do
                    local lit = rnd(1, 10) > (night and 4 or 8)
                    add('<rect x="%d" y="%d" width="12" height="16" fill="%s"/>', wx, wy, lit and "#fff" or (night and "#555" or "#8c8c8c"))
                end
            end
            x = x + w + rnd(4, 26)
        end
        add('<rect x="0" y="%d" width="%d" height="%d" fill="%s"/>', hz, W, o.h - hz, g)
        add('<rect x="0" y="%d" width="%d" height="5" fill="#999"/>', hz, W)
        for i = 0, 11 do add('<rect x="%d" y="%d" width="56" height="7" fill="#fff"/>', i * 96 + 10, hz + 58) end
        add('<g transform="translate(%d %d)"><path d="M0 0h150q14 0 14-14v-14q0-10-12-12l-30-6-26-26h-56l-24 28-14 2q-10 2-10 14v18q0 10 8 10z" fill="#555"/><path d="M46-46l16-18h16v18zM86-46v-18h14l18 18z" fill="#fff"/><circle cx="34" cy="2" r="15" fill="#333"/><circle cx="124" cy="2" r="15" fill="#333"/></g>', 620, hz + 46)
    else
    add('<rect x="0" y="%d" width="%d" height="%d" fill="%s"/>', hz, W, o.h - hz, wat)
    for i = 0, 8 do
        local w = 150 - i * 9
        add('<rect x="%.0f" y="%d" width="%d" height="6" fill="%s"/>', gx - w / 2 + rnd(-26, 26), hz + 14 + i * 17, w, night and "#ccc" or "#fff")
    end
    for _ = 1, 16 do
        add('<rect x="%d" y="%d" width="%d" height="4" fill="#ccc"/>', rnd(0, W), hz + rnd(16, 165), rnd(40, 130))
    end
    local pc = night and "#888" or "#666"
    add('<path d="M0 %dQ130 %d 250 %dQ120 %d 0 %dZ" fill="%s"/>', hz - 30, hz - 52, hz + 12, hz + 34, hz + 30, pc)
    local k = o.palms or .88
    s[#s + 1] = palm(92, hz - 20, 250 * k, 30, pc) .. palm(168, hz - 6, 180 * k, -22, pc) .. palm(38, hz - 16, 170 * k, -12, pc)
    s[#s + 1] = boat(o.boat[1], o.boat[2], o.boat[3], night and "#666" or "#444")
    end
    if (o.wx or 0) >= 51 and (o.wx or 0) ~= 71 then
        for _ = 1, 70 do
            local x, y = rnd(0, W), rnd(330, hz)
            add('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#999" stroke-width="4"/>', x, y, x - 9, y + 34)
        end
    end
    s[#s + 1] = "</svg>"
    return table.concat(s), at
end

Scene.sun = sun
-- Small weather icons.
function Scene.icon(code)
    local b = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">'
    local cl = '<path d="M58 150h84a30 30 0 0 0 4-60 44 44 0 0 0-84-12 36 36 0 0 0-4 72z" fill="#fff" stroke="#000" stroke-width="7"/>'
    if code <= 1 then return b .. sun(100, 100, 42) .. "</svg>" end
    if code == 2 then return b .. sun(132, 72, 30) .. cl .. "</svg>" end
    if code >= 51 then
        local r = ""
        for i = 0, 2 do r = r .. f('<line x1="%d" y1="162" x2="%d" y2="188" stroke="#000" stroke-width="7"/>', 76 + i * 28, 68 + i * 28) end
        return b .. cl .. r .. "</svg>"
    end
    return b .. cl .. "</svg>"
end

function Scene.words(code)
    if not code then return "" end
    if code == 0 then return "Clear" elseif code == 1 then return "Mostly clear" elseif code == 2 then return "Partly cloudy"
    elseif code == 3 then return "Cloudy" elseif code <= 48 then return "Fog" elseif code <= 57 then return "Drizzle"
    elseif code <= 67 then return "Rain" elseif code <= 77 then return "Snow" elseif code <= 82 then return "Showers"
    elseif code <= 86 then return "Snow showers" else return "Thunderstorm" end
end

return Scene
