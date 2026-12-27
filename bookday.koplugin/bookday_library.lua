-- Finds the books and their covers, and opens them.
local lfs = require("libs/libkoreader-lfs")
local Library = {}

local AMAZON = { kfx = true, azw3 = true, mobi = true, pdf = true, prc = true }
local KOREADER = { epub = true, fb2 = true, djvu = true, cbz = true }
local GUTENBERG = { pg2554 = "Crime and Punishment", pg2701 = "Moby Dick", pg58585 = "The Prophet" }

function Library.title(file, names)
    local base = file:match("([^/]+)%.%w+$") or file
    local short = base:gsub("_%w+$", function(id) return #id == 33 and "" or id end)
    if names and (names[short] or names[base]) then return names[short] or names[base] end
    local pg = short:match("^(pg%d+)")
    if pg and GUTENBERG[pg] then return GUTENBERG[pg] end
    local t = short:gsub("%-by%-.*", ""):gsub("%-z%-lib.*", ""):gsub("%(b%-ok%.cc%)", ""):gsub("^%[%]_*", ""):gsub("_compress$", ""):gsub("_optimize.*$", "")
    if t:find(" ") then t = t:gsub("^.- %- (.*)$", "%1"):gsub("_ .*$", "") else t = t:gsub("[-_]+", " ") end
    t = t:gsub("_", " "):gsub("%s+", " "):gsub("^%s", ""):gsub("%s$", "")
    if not t:find("%u") then
        local small = { of = true, the = true, ["and"] = true, on = true, a = true, to = true, ["in"] = true }
        t = t:gsub("%S+", function(w) return small[w] and w or (w:gsub("^%l", string.upper)) end)
    end
    return (t:gsub("^%l", string.upper))
end

local function key(t) return (t:lower():gsub("sindhi", ""):gsub("[%s%p]", "")) end

local function scan(dir, depth, out)
    local ok, iter, obj = pcall(lfs.dir, dir)
    if not ok then return end
    for name in iter, obj do
        if name:sub(1, 1) ~= "." and not name:match("%.sdr$") and name ~= "dictionaries" then
            local path = dir .. "/" .. name
            local a = lfs.attributes(path)
            if a and a.mode == "directory" then
                if depth > 0 then scan(path, depth - 1, out) end
            elseif a then
                local ext = (name:match("%.(%w+)$") or ""):lower()
                if AMAZON[ext] or KOREADER[ext] then
                    out[#out + 1] = { file = path, ext = ext, time = a.modification, amazon = AMAZON[ext] or false }
                end
            end
        end
    end
end

-- root: storage root. names: file name to title. covers: folder with the person's own cover pictures.
function Library.load(root, names, covers, opened)
    local books, seen = {}, {}
    scan(root .. "/documents", 2, books)
    local extra = {}
    scan(root .. "/Books", 3, extra)
    for _, b in ipairs(books) do b.title = Library.title(b.file, names); b.key = key(b.title); seen[b.key] = true end
    -- EPUB copies first, so a book kept as both EPUB and PDF appears once.
    table.sort(extra, function(a, b) return (a.ext == "epub" and 0 or 1) < (b.ext == "epub" and 0 or 1) end)
    for _, b in ipairs(extra) do
        b.amazon = false -- Amazon's viewer only opens what is in documents
        b.title = Library.title(b.file, names); b.key = key(b.title)
        if not seen[b.key] then seen[b.key] = true; books[#books + 1] = b end
    end
    -- Amazon stores a small cover at the same moment as the book.
    local thumbs, tdir = {}, root .. "/system/thumbnails"
    local ok, iter, obj = pcall(lfs.dir, tdir)
    if ok then
        for n in iter, obj do
            if n:match("^thumbnail_%w+%.jpg$") then
                thumbs[#thumbs + 1] = { file = tdir .. "/" .. n, time = lfs.attributes(tdir .. "/" .. n, "modification") }
            end
        end
    end
    for _, b in ipairs(books) do
        for _, e in ipairs({ "png", "jpg" }) do
            local c = covers and covers .. "/" .. b.title .. "." .. e
            if c and lfs.attributes(c, "mode") == "file" then b.cover = c end
        end
        if not b.cover and b.ext == "kfx" then
            local best, gap = nil, 5
            for _, t in ipairs(thumbs) do
                local g = math.abs(t.time - b.time)
                if g < gap then best, gap = t.file, g end
            end
            b.cover = best
        end
        b.sindhi = b.title:find("[\216-\219]") ~= nil
        b.opened = opened and opened[b.file] or nil
    end
    table.sort(books, function(a, b)
        local x, y = a.opened or 0, b.opened or 0
        if x ~= y then return x > y end
        if a.time ~= b.time then return a.time > b.time end
        return a.title < b.title
    end)
    return books
end

function Library.uri(path)
    return "app://com.lab126.booklet.reader" .. path:gsub("[^%w%-%._~/]", function(c) return string.format("%%%02X", c:byte()) end)
end

-- Waits for KOReader to close, then asks the Kindle to open the book in Amazon's viewer.
function Library.openInAmazon(path)
    local sh = "/tmp/bookday-open.sh"
    local h = io.open(sh, "w")
    if not h then return false end
    h:write([[#!/bin/sh
# Started by BookDay. Opens one book in the Kindle's own viewer.
L="]] .. (Library.report or "/tmp/bookday-report.txt") .. [["
U="]] .. Library.uri(path) .. [["
say() { echo "opener: $1" >> "$L"; }
app() { lipc-get-prop com.lab126.appmgrd activeApp 2>/dev/null; }
n=0
while pidof reader.lua >/dev/null 2>&1; do
    sleep 1; n=$((n + 1)); [ $n -gt 30 ] && { say "KOReader did not close"; exit 1; }
done
m=0
while [ -e /var/tmp/koreader.sh ] && [ $m -lt 15 ]; do sleep 1; m=$((m + 1)); done
say "KOReader closed after $n s, start script after $m s"
sleep 4
for i in 1 2 3; do
    lipc-set-prop com.lab126.appmgrd start "$U"
    sleep 8
    A="$(app)"; say "try $i, now showing $A"
    case "$A" in *reader*) exit 0;; esac
done
]])
    h:close()
    os.execute("nohup setsid sh " .. sh .. " >/dev/null 2>&1 &")
    return true
end

return Library
