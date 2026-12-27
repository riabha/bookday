#!/bin/sh
# Builds the helper for Kindles (static, ARMv7, soft-float calls, so it runs on old and new firmware).
# Needs: pip install ziglang
cd "$(dirname "$0")" && python3 -m ziglang cc -target arm-linux-musleabi -mcpu=generic+v7a -Os -static -s -Wall -o ../bookday.koplugin/native/bookdayd bookdayd.c
