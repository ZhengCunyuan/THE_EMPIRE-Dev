CC := gcc
CFLAGS := -Wall -Wextra -O2 -std=c11 -Iinclude
LDFLAGS := -lm

CORE_SRCS := \
	src/core.c \
	src/bot.c \
	src/combat.c \
	src/vision.c \
	src/skill.c \
	src/alliance.c \
	src/skills/sk_passive_stats.c \
	src/skills/sk_offense.c \
	src/skills/sk_defense_mobility.c \
	src/skills/sk_summons.c \
	src/skills/sk_recon.c \
	src/skills/sk_control.c \
	src/skills/skill_registry.c

CLI_SRCS := $(CORE_SRCS) src/main.c
DLL_SRCS := $(CORE_SRCS) src/bridge_api.c

.PHONY: all cli dll demo clean test

all: cli dll

build:
	@mkdir -p build

cli: build
	$(CC) $(CFLAGS) $(CLI_SRCS) -o build/empire_cli.exe $(LDFLAGS)

dll: build
	$(CC) $(CFLAGS) -shared $(DLL_SRCS) -o build/empire_core.dll -static-libgcc $(LDFLAGS)

demo: build
	$(CC) $(CFLAGS) -DAI_SANDBOX_PREVIEW -shared $(DLL_SRCS) -o build/empire_core.dll -static-libgcc $(LDFLAGS)

test: cli
	./build/empire_cli.exe

clean:
	rm -rf build
