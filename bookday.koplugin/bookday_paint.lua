-- Draws on a 1072 x 1448 grid, scaled to the real screen.
local Blitbuffer = require("ffi/blitbuffer")
local Font = require("ui/font")
local RenderImage = require("ui/renderimage")
local Screen = require("device").screen
local TextWidget = require("ui/widget/textwidget")

local Paint = {}
Paint.__index = Paint
local FONTS = "../plugins/bookday.koplugin/fonts/BookDaySerif-"

function Paint.new(bb, w, h)
    return setmetatable({ bb = bb, w = w, h = h, s = w / 1072, H = math.floor(h / (w / 1072)) }, Paint)
end

function Paint.grey(v) return Blitbuffer.Color8(v) end
local function px(self, v) return math.floor(v * self.s + 0.5) end

local function face(self, size, bold)
    local want = size * self.s
    local unit = Screen:scaleBySize(1000000) / 1000000
    return Font:getFace(FONTS .. (bold and "Bold" or "Regular") .. ".ttf", want / unit) or Font:getFace("cfont", want / unit)
end

-- o: size, bold, align (left, right, center), grey, width. y is the top of the line.
function Paint:text(str, x, y, o)
    o = o or {}
    local t = TextWidget:new{
        text = str, face = face(self, o.size or 40, o.bold), bold = false,
        fgcolor = Paint.grey(o.grey or 0), max_width = o.width and px(self, o.width) or nil, padding = 0,
    }
    local w = t:getSize().w
    local left = px(self, x)
    if o.align == "right" then left = left - w elseif o.align == "center" then left = left - math.floor(w / 2) end
    if not o.measure then
        -- Line up on the baseline, so mixed scripts and sizes sit level.
        local base = px(self, y) + math.floor((o.size or 40) * self.s * 0.95)
        t:paintTo(self.bb, left, base - t:getBaseline())
    end
    t:free()
    return w / self.s
end

function Paint:measure(str, o)
    local c = {}
    for k, v in pairs(o) do c[k] = v end
    c.measure = true
    return self:text(str, 0, 0, c)
end

-- Wraps on spaces. Returns the y below the last line.
function Paint:wrap(str, x, y, width, o)
    local lines, line = {}, ""
    for word in str:gmatch("%S+") do
        local try = line == "" and word or line .. " " .. word
        if line ~= "" and self:measure(try, o) > width then
            lines[#lines + 1] = line; line = word
        else
            line = try
        end
    end
    lines[#lines + 1] = line
    local max = o.lines or 99
    local lh = o.height or (o.size or 40) * 1.15
    for i = 1, math.min(#lines, max) do
        local s = lines[i]
        if i == max and #lines > max then s = s .. "…" end
        local c = {}
        for k, v in pairs(o) do c[k] = v end
        c.width = width
        self:text(s, x, y, c)
        y = y + lh
    end
    return y
end

function Paint:rect(x, y, w, h, grey, radius)
    if radius then
        self.bb:paintRoundedRect(px(self, x), px(self, y), px(self, w), px(self, h), Paint.grey(grey), px(self, radius))
    else
        self.bb:paintRect(px(self, x), px(self, y), px(self, w), px(self, h), Paint.grey(grey))
    end
end

function Paint:frame(x, y, w, h, line, grey, radius)
    self.bb:paintBorder(px(self, x), px(self, y), px(self, w), px(self, h), math.max(1, px(self, line)), Paint.grey(grey), radius and px(self, radius) or 0)
end

function Paint:line(x, y, w, grey) self.bb:paintRect(px(self, x), px(self, y), px(self, w), math.max(1, px(self, 2)), Paint.grey(grey or 180)) end

function Paint:circle(x, y, r, grey, inner)
    self.bb:paintCircle(px(self, x), px(self, y), px(self, r), Paint.grey(grey))
    if inner then self.bb:paintCircle(px(self, x), px(self, y), px(self, r - inner), Paint.grey(255)) end
end

-- Fits a picture inside w x h. Returns the size it used.
function Paint:picture(file, x, y, w, h, o)
    o = o or {}
    local ok, img = pcall(RenderImage.renderImageFile, RenderImage, file, false)
    if not ok or not img then return nil end
    local iw, ih = img:getWidth(), img:getHeight()
    local k = math.min(px(self, w) / iw, px(self, h) / ih)
    local nw, nh = math.floor(iw * k), math.floor(ih * k)
    img = RenderImage:scaleBlitBuffer(img, nw, nh, true)
    local left = px(self, x) + (o.center and math.floor((px(self, w) - nw) / 2) or 0)
    local top = px(self, y) + (o.bottom and px(self, h) - nh or 0)
    self.bb:blitFrom(img, left, top, 0, 0, nw, nh)
    img:free()
    self.bb:paintBorder(left, top, nw, nh, math.max(1, px(self, 2)), Paint.grey(0))
    return nw / self.s, nh / self.s, (left) / self.s, (top) / self.s
end

function Paint:svg(data, x, y, w, h, cache)
    local name = cache or os.tmpname()
    local f = io.open(name, "w")
    if not f then return end
    f:write(data); f:close()
    local ok, img = pcall(RenderImage.renderSVGImageFile, RenderImage, name, px(self, w), px(self, h))
    os.remove(name)
    if not ok or not img then return end
    self.bb:alphablitFrom(img, px(self, x), px(self, y), 0, 0, img:getWidth(), img:getHeight())
    img:free()
end

return Paint
