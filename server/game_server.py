#!/usr/bin/env python3
"""
《帝国余烬：暗林法则》零依赖本地图形桥接服务
- 使用 Python 标准库 ctypes 加载 build/empire_core.dll
- 8765 端口提供静态前端页面 (frontend/)
- 8766 端口提供 RFC6455 WebSocket 60FPS 实时状态流与键鼠指令通道
"""

import base64
import ctypes
import hashlib
import http.server
import json
import os
import socket
import socketserver
import struct
import sys
import threading
import time
import webbrowser

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")
DLL_PATH = os.path.join(ROOT_DIR, "build", "empire_core.dll")

HTTP_PORT = 8765
WS_PORT = 8766
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"


class EmpireBridge:
    def __init__(self, dll_path: str):
        if not os.path.exists(dll_path):
            raise FileNotFoundError(f"未找到编译产物 {dll_path}，请先运行 build.bat")
        self.lib = ctypes.CDLL(dll_path)

        self.lib.empire_create.argtypes = [ctypes.c_uint]
        self.lib.empire_create.restype = ctypes.c_void_p

        self.lib.empire_destroy.argtypes = [ctypes.c_void_p]
        self.lib.empire_destroy.restype = None

        self.lib.empire_reset.argtypes = [ctypes.c_void_p, ctypes.c_uint]
        self.lib.empire_reset.restype = None
        self.lib.empire_train.argtypes = [ctypes.c_void_p, ctypes.c_int]
        self.lib.empire_train.restype = None

        self.lib.empire_step.argtypes = [
            ctypes.c_void_p,
            ctypes.c_float, ctypes.c_float,
            ctypes.c_float, ctypes.c_float,
            ctypes.c_int, ctypes.c_int,
            ctypes.c_float, ctypes.c_float,
            ctypes.c_int, ctypes.c_int,
            ctypes.c_float,
        ]
        self.lib.empire_step.restype = None

        self.lib.empire_export_json.argtypes = [
            ctypes.c_void_p,
            ctypes.c_int, ctypes.c_int,
            ctypes.c_char_p, ctypes.c_int,
        ]
        self.lib.empire_export_json.restype = ctypes.c_int

        self.lib.empire_debug_grant_skill.argtypes = [
            ctypes.c_void_p, ctypes.c_int, ctypes.c_int
        ]
        self.lib.empire_debug_grant_skill.restype = None

        self.lib.empire_debug_set_alliance.argtypes = [
            ctypes.c_void_p, ctypes.c_int, ctypes.c_int
        ]
        self.lib.empire_debug_set_alliance.restype = None

        self.lib.empire_is_demo_mode.argtypes = []
        self.lib.empire_is_demo_mode.restype = ctypes.c_int

        self.lock = threading.Lock()
        self.frame_cond = threading.Condition(self.lock)
        self.state = self.lib.empire_create(int(time.time()) & 0xFFFFFFFF)
        self.json_buf = ctypes.create_string_buffer(131072)
        self.latest_snapshot = b"{}"
        self.frame_seq = 0
        self.active_clients = 0

        self.input_state = {
            "moveX": 0.0,
            "moveY": 0.0,
            "aimX": 2400.0,
            "aimY": 1800.0,
            "firing": 0,
            "castSlot": -1,
            "skillX": 2400.0,
            "skillY": 1800.0,
            "skillTargetId": -1,
            "allyTargetId": -1,
            "godView": 0,
            "paused": True,
        }
        # 生成初始快照
        self.latest_snapshot = self._export_snapshot_unlocked()

    def _export_snapshot_unlocked(self) -> bytes:
        length = self.lib.empire_export_json(
            self.state, 0, self.input_state["godView"], self.json_buf, len(self.json_buf)
        )
        return self.json_buf.raw[:length]

    def on_client_connect(self):
        with self.lock:
            self.active_clients += 1

    def on_client_disconnect(self):
        with self.lock:
            self.active_clients = max(0, self.active_clients - 1)
            if self.active_clients == 0:
                self.input_state["paused"] = True
                self.input_state["moveX"] = 0.0
                self.input_state["moveY"] = 0.0
                self.input_state["firing"] = 0

    def start_sim_loop(self):
        """全局唯一 60Hz 仿真线程：无论连接多少个浏览器标签页，游戏严格按 1.0x 真实时间步进"""
        def sim_worker():
            target_dt = 1.0 / 60.0
            last_time = time.perf_counter()
            while True:
                now = time.perf_counter()
                dt = now - last_time
                if dt < target_dt:
                    time.sleep(target_dt - dt)
                    now = time.perf_counter()
                    dt = now - last_time
                last_time = now
                if dt > 0.05:
                    dt = 0.05
                elif dt < 0.001:
                    dt = 0.001

                with self.frame_cond:
                    if self.active_clients > 0 and not self.input_state["paused"]:
                        self.lib.empire_step(
                            self.state,
                            self.input_state["moveX"],
                            self.input_state["moveY"],
                            self.input_state["aimX"],
                            self.input_state["aimY"],
                            self.input_state["firing"],
                            self.input_state["castSlot"],
                            self.input_state["skillX"],
                            self.input_state["skillY"],
                            self.input_state["skillTargetId"],
                            self.input_state["allyTargetId"],
                            dt,
                        )
                        self.input_state["castSlot"] = -1
                        self.input_state["skillTargetId"] = -1
                        self.input_state["allyTargetId"] = -1

                    if self.active_clients > 0:
                        self.latest_snapshot = self._export_snapshot_unlocked()
                        self.frame_seq += 1
                        self.frame_cond.notify_all()

        t = threading.Thread(target=sim_worker, daemon=True)
        t.start()

    def wait_next_snapshot(self, last_seq: int, timeout: float = 0.25):
        with self.frame_cond:
            if self.frame_seq == last_seq:
                self.frame_cond.wait(timeout=timeout)
            return self.frame_seq, self.latest_snapshot

    def handle_client_msg(self, payload: dict):
        with self.lock:
            msg_type = payload.get("type", "input")
            if msg_type == "input":
                self.input_state["moveX"] = float(payload.get("moveX", 0.0))
                self.input_state["moveY"] = float(payload.get("moveY", 0.0))
                self.input_state["aimX"] = float(payload.get("aimX", 2400.0))
                self.input_state["aimY"] = float(payload.get("aimY", 1800.0))
                self.input_state["firing"] = int(payload.get("firing", 0))
                if payload.get("castSlot", -1) >= 0:
                    self.input_state["castSlot"] = int(payload["castSlot"])
                    self.input_state["skillX"] = float(payload.get("skillX", self.input_state["aimX"]))
                    self.input_state["skillY"] = float(payload.get("skillY", self.input_state["aimY"]))
                    self.input_state["skillTargetId"] = int(payload.get("skillTargetId", -1))
                if payload.get("allyTargetId", -1) >= 0:
                    self.input_state["allyTargetId"] = int(payload["allyTargetId"])
                if "godView" in payload:
                    self.input_state["godView"] = int(payload["godView"])
                if "paused" in payload:
                    self.input_state["paused"] = bool(payload["paused"])
            elif msg_type in ("reset", "train"):
                self.input_state.update(moveX=0, moveY=0, firing=0, castSlot=-1,
                                        allyTargetId=-1, skillTargetId=-1, godView=0)
                if msg_type == "train":
                    self.lib.empire_train(self.state, int(payload["lesson"]))
                    return
                seed = int(payload.get("seed", int(time.time() * 1000) & 0xFFFFFFFF))
                self.lib.empire_reset(self.state, seed)
            elif msg_type == "grantSkill":
                fid = int(payload.get("fleetId", 0))
                sk = int(payload.get("skillType", 1))
                self.lib.empire_debug_grant_skill(self.state, fid, sk)
            elif msg_type == "debugAlly":
                a = int(payload.get("fleetA", 0))
                b = int(payload.get("fleetB", 1))
                self.lib.empire_debug_set_alliance(self.state, a, b)

    def step_and_snapshot(self, dt: float) -> bytes:
        with self.lock:
            if not self.input_state["paused"]:
                self.lib.empire_step(
                    self.state,
                    self.input_state["moveX"],
                    self.input_state["moveY"],
                    self.input_state["aimX"],
                    self.input_state["aimY"],
                    self.input_state["firing"],
                    self.input_state["castSlot"],
                    self.input_state["skillX"],
                    self.input_state["skillY"],
                    self.input_state["skillTargetId"],
                    self.input_state["allyTargetId"],
                    dt,
                )
                # 单次技能释放与结盟请求在消费后立即清零
                self.input_state["castSlot"] = -1
                self.input_state["skillTargetId"] = -1
                self.input_state["allyTargetId"] = -1

            length = self.lib.empire_export_json(
                self.state, 0, self.input_state["godView"], self.json_buf, len(self.json_buf)
            )
            return self.json_buf.raw[:length]


def ws_recv_frame(conn: socket.socket):
    """读取一个完整的 RFC 6455 WebSocket 帧，返回 (opcode, payload_bytes)"""
    header = b""
    while len(header) < 2:
        chunk = conn.recv(2 - len(header))
        if not chunk:
            return None, None
        header += chunk

    b1, b2 = header[0], header[1]
    opcode = b1 & 0x0F
    masked = (b2 & 0x80) != 0
    length = b2 & 0x7F

    if length == 126:
        ext = b""
        while len(ext) < 2:
            c = conn.recv(2 - len(ext))
            if not c:
                return None, None
            ext += c
        length = struct.unpack("!H", ext)[0]
    elif length == 127:
        ext = b""
        while len(ext) < 8:
            c = conn.recv(8 - len(ext))
            if not c:
                return None, None
            ext += c
        length = struct.unpack("!Q", ext)[0]

    mask_key = b""
    if masked:
        while len(mask_key) < 4:
            c = conn.recv(4 - len(mask_key))
            if not c:
                return None, None
            mask_key += c

    data = bytearray()
    while len(data) < length:
        c = conn.recv(min(65536, length - len(data)))
        if not c:
            return None, None
        data.extend(c)

    if masked:
        for i in range(length):
            data[i] ^= mask_key[i % 4]

    return opcode, bytes(data)


def ws_send_text(conn: socket.socket, payload: bytes):
    """发送单帧未分片 WebSocket 文本消息"""
    length = len(payload)
    if length < 126:
        header = struct.pack("!BB", 0x81, length)
    elif length < 65536:
        header = struct.pack("!BBH", 0x81, 126, length)
    else:
        header = struct.pack("!BBQ", 0x81, 127, length)
    conn.sendall(header + payload)


def handle_ws_client(conn: socket.socket, bridge: EmpireBridge):
    try:
        conn.settimeout(5.0)
        req = conn.recv(4096).decode("utf-8", errors="ignore")
        key = None
        for line in req.split("\r\n"):
            if line.lower().startswith("sec-websocket-key:"):
                key = line.split(":", 1)[1].strip()
                break
        if not key:
            conn.close()
            return

        accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode("utf-8")).digest()).decode("ascii")
        resp = (
            "HTTP/1.1 101 Switching Protocols\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
        )
        conn.sendall(resp.encode("ascii"))
        conn.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        conn.settimeout(None)

        stop_flag = threading.Event()

        def recv_loop():
            while not stop_flag.is_set():
                try:
                    opcode, data = ws_recv_frame(conn)
                    if opcode is None or opcode == 0x8:
                        break
                    if opcode == 0x9:  # ping -> pong
                        conn.sendall(b"\x8A\x00")
                        continue
                    if opcode == 0x1 and data:
                        msg = json.loads(data.decode("utf-8"))
                        bridge.handle_client_msg(msg)
                except Exception:
                    break
            stop_flag.set()

        t = threading.Thread(target=recv_loop, daemon=True)
        t.start()

        bridge.on_client_connect()
        try:
            last_seq = -1
            while not stop_flag.is_set():
                seq, snap = bridge.wait_next_snapshot(last_seq, timeout=0.25)
                if seq == last_seq:
                    continue
                last_seq = seq
                try:
                    ws_send_text(conn, snap)
                except Exception:
                    break
        finally:
            bridge.on_client_disconnect()
            stop_flag.set()
    finally:
        try:
            conn.close()
        except Exception:
            pass


def start_ws_server(bridge: EmpireBridge):
    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind(("127.0.0.1", WS_PORT))
    srv.listen(8)
    print(f"[WS] 实时游戏状态流就绪: ws://127.0.0.1:{WS_PORT}")
    while True:
        conn, _ = srv.accept()
        threading.Thread(target=handle_ws_client, args=(conn, bridge), daemon=True).start()


class QuietStaticHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()

    def log_message(self, format, *args):
        pass


def main():
    bridge = EmpireBridge(DLL_PATH)
    bridge.start_sim_loop()
    mode_label = "底座沙盒预览模式 (demo)" if bridge.lib.empire_is_demo_mode() else "标准组员联调模式"
    print("============================================================")
    print("  《帝国余烬：暗林法则》 C 引擎图形运行桥接器")
    print(f"  当前内核模式: {mode_label}")
    print(f"  前端界面地址: http://127.0.0.1:{HTTP_PORT}")
    print("============================================================")

    ws_thread = threading.Thread(target=start_ws_server, args=(bridge,), daemon=True)
    ws_thread.start()

    if "--no-browser" not in sys.argv:
        threading.Timer(0.6, lambda: webbrowser.open(f"http://127.0.0.1:{HTTP_PORT}")).start()

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", HTTP_PORT), QuietStaticHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务已关闭。")


if __name__ == "__main__":
    main()
