#!/usr/bin/env python3
"""
《帝国余烬：暗林法则》AI 图生 3D 飞船自动化管线 (零第三方依赖，仅用 Python 标准库)
功能：
  1. 自动从项目根目录 `.env` 读取 `TRIPO_API_KEY`（优先）或 `MESHY_API_KEY`
  2. 上传本地飞船参考图 -> 调用图生 3D API 生成带 PBR 贴图的 `.glb`
  3. 下载原始模型至 `public/models/<name>_raw.glb`
  4. 自动调用 Blender (`scripts/optimize_3d_ship_blender.py`) 执行：
     - 减面优化（旗舰 <= 25,000 三角面，护卫舰 <= 8,000 三角面）
     - 原点居中 & 舰首对齐 -Z 轴（+Y 朝上）
     - PBR 材质亮度/金属度校准以匹配暗黑星门背景
     - 同步导出至 `public/models/` 与 `frontend/models/` 直接替换开场 3D 舰队

用法示例：
  python scripts/gen_3d_ship.py --image frontend/assets/ship_player.png --role flagship
  python scripts/gen_3d_ship.py --image my_escort_ref.png --role escort --yaw-deg 180
"""

import argparse
import base64
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT_DIR / ".env"
PUBLIC_MODELS_DIR = ROOT_DIR / "public" / "models"
FRONTEND_MODELS_DIR = ROOT_DIR / "frontend" / "models"
BLENDER_SCRIPT = ROOT_DIR / "scripts" / "optimize_3d_ship_blender.py"

DEFAULT_BLENDER_CANDIDATES = [
    r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe",
    r"C:\Program Files\Blender Foundation\Blender 4.3\blender.exe",
    r"C:\Program Files\Blender Foundation\Blender 4.2\blender.exe",
]


def load_dotenv(path: Path) -> dict:
    env = dict(os.environ)
    if not path.exists():
        return env
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and v:
            env[k] = v
    return env


def http_json(url: str, method: str = "GET", headers: dict = None, body: bytes = None, timeout: int = 60) -> dict:
    hdrs = {"User-Agent": "curl/8.5.0", "Accept": "application/json"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, data=body, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {e.code} 请求失败 ({url}): {detail}") from e


def download_file(url: str, dest: Path):
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "TheEmpire-3DPipeline/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(dest, "wb") as f:
        shutil.copyfileobj(resp, f)
    print(f"[OK] 已下载原始 3D 模型: {dest} ({dest.stat().st_size:,} bytes)")


# ============================ 1. Tripo3D Provider ============================
def generate_via_tripo(image_path: Path, api_key: str, out_raw_glb: Path):
    print(f"[Tripo3D] 正在上传参考图: {image_path}")
    mime_type = mimetypes.guess_type(str(image_path))[0] or "image/png"
    ext = image_path.suffix.lstrip(".").lower() or "png"
    if ext == "jpg":
        ext = "jpeg"

    boundary = f"----TheEmpireBoundary{uuid.uuid4().hex}"
    img_bytes = image_path.read_bytes()
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{image_path.name}"\r\n'
        f"Content-Type: {mime_type}\r\n\r\n"
    ).encode("utf-8") + img_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

    up_resp = http_json(
        "https://api.tripo3d.ai/v2/openapi/upload",
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        body=body,
        timeout=90,
    )
    image_token = (up_resp.get("data") or {}).get("image_token")
    if not image_token:
        raise RuntimeError(f"Tripo3D 上传失败，未返回 image_token: {up_resp}")
    print(f"[Tripo3D] 上传成功，image_token={image_token[:16]}...")

    task_payload = {
        "type": "image_to_model",
        "model_version": "v2.5-20250123",
        "file": {"type": ext, "file_token": image_token},
        "texture": True,
        "pbr": True,
    }
    task_resp = http_json(
        "https://api.tripo3d.ai/v2/openapi/task",
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        body=json.dumps(task_payload).encode("utf-8"),
    )
    task_id = (task_resp.get("data") or {}).get("task_id")
    if not task_id:
        raise RuntimeError(f"Tripo3D 创建任务失败: {task_resp}")
    print(f"[Tripo3D] 已提交图生 3D 任务: task_id={task_id}，等待云端建模...")

    poll_url = f"https://api.tripo3d.ai/v2/openapi/task/{task_id}"
    for attempt in range(120):
        time.sleep(3)
        st = http_json(poll_url, headers={"Authorization": f"Bearer {api_key}"})
        data = st.get("data") or {}
        status = data.get("status", "unknown")
        progress = data.get("progress", 0)
        print(f"  [Tripo3D] 状态={status} 进度={progress}% ({attempt * 3}s)")
        if status == "success":
            out = data.get("output") or {}
            glb_url = out.get("pbr_model") or out.get("model") or out.get("base_model")
            if not glb_url:
                raise RuntimeError(f"Tripo3D 任务成功但未找到 GLB 下载地址: {data}")
            download_file(glb_url, out_raw_glb)
            return
        if status in ("failed", "cancelled", "banned", "expired"):
            raise RuntimeError(f"Tripo3D 建模失败: {data}")

    raise TimeoutError("Tripo3D 建模轮询超时（>360s）")


# ============================ 2. Meshy Provider ============================
def generate_via_meshy(image_path: Path, api_key: str, out_raw_glb: Path):
    print(f"[Meshy] 正在编码参考图并提交 Image-to-3D 任务: {image_path}")
    mime_type = mimetypes.guess_type(str(image_path))[0] or "image/png"
    b64 = base64.b64encode(image_path.read_bytes()).decode("ascii")
    data_uri = f"data:{mime_type};base64,{b64}"

    payload = {
        "image_url": data_uri,
        "enable_pbr": True,
        "should_remesh": True,
        "should_texture": True,
    }
    create_resp = http_json(
        "https://api.meshy.ai/openapi/v1/image-to-3d",
        method="POST",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        body=json.dumps(payload).encode("utf-8"),
        timeout=90,
    )
    task_id = create_resp.get("result")
    if not task_id:
        raise RuntimeError(f"Meshy 创建任务失败: {create_resp}")
    print(f"[Meshy] 已提交图生 3D 任务: task_id={task_id}，等待云端建模...")

    poll_url = f"https://api.meshy.ai/openapi/v1/image-to-3d/{task_id}"
    for attempt in range(150):
        time.sleep(4)
        data = http_json(poll_url, headers={"Authorization": f"Bearer {api_key}"})
        status = data.get("status", "UNKNOWN")
        progress = data.get("progress", 0)
        print(f"  [Meshy] 状态={status} 进度={progress}% ({attempt * 4}s)")
        if status == "SUCCEEDED":
            glb_url = (data.get("model_urls") or {}).get("glb")
            if not glb_url:
                raise RuntimeError(f"Meshy 任务成功但未找到 GLB 下载地址: {data}")
            download_file(glb_url, out_raw_glb)
            return
        if status in ("FAILED", "CANCELED", "EXPIRED"):
            raise RuntimeError(f"Meshy 建模失败: {data}")

    raise TimeoutError("Meshy 建模轮询超时（>600s）")


# ============================ 3. Blender 自动减面与对齐衔接 ============================
def find_blender_exe(env: dict) -> str:
    custom = env.get("BLENDER_EXE", "").strip()
    if custom and Path(custom).exists():
        return custom
    for cand in DEFAULT_BLENDER_CANDIDATES:
        if Path(cand).exists():
            return cand
    found = shutil.which("blender")
    if found:
        return found
    raise FileNotFoundError("未找到 Blender 可执行文件，请在 .env 中设置 BLENDER_EXE")


def run_blender_optimize(raw_glb: Path, role: str, out_name: str, yaw_deg: float, env: dict):
    blender_exe = find_blender_exe(env)
    max_tris = 25000 if role == "flagship" else 8000
    target_len = 4.6 if role == "flagship" else 4.2
    out_public = PUBLIC_MODELS_DIR / out_name
    out_frontend = FRONTEND_MODELS_DIR / out_name

    cmd = [
        blender_exe,
        "--background",
        "--python", str(BLENDER_SCRIPT),
        "--",
        "--input", str(raw_glb),
        "--out-public", str(out_public),
        "--out-frontend", str(out_frontend),
        "--max-tris", str(max_tris),
        "--target-length", str(target_len),
        "--yaw-deg", str(yaw_deg),
    ]
    print(f"\n[Blender] 启动自动减面与暗黑星门 PBR 校准 (上限 {max_tris:,} 面)...")
    res = subprocess.run(cmd, check=False)
    if res.returncode != 0:
        raise RuntimeError(f"Blender 后处理失败，退出码: {res.returncode}")
    print(f"[ALL DONE] 已直接替换实机 3D 模型:\n  - {out_public}\n  - {out_frontend}")


def main():
    parser = argparse.ArgumentParser(description="《帝国余烬》AI 图生 3D 飞船生成与 Blender 自动优化管线")
    parser.add_argument("--image", required=True, help="飞船参考图路径（如 frontend/assets/ship_player.png）")
    parser.add_argument("--role", choices=["flagship", "escort"], default="flagship", help="舰船角色：flagship(<=2.5万面) 或 escort(<=8千面)")
    parser.add_argument("--provider", choices=["auto", "tripo", "meshy"], default="auto", help="API 提供商（默认自动检测 .env）")
    parser.add_argument("--out", default="", help="输出文件名（默认 flagship_hero.glb 或 escort_hero.glb）")
    parser.add_argument("--yaw-deg", type=float, default=0.0, help="额外水平旋转校正角度（若生成模型船头朝反，可传 180）")
    parser.add_argument("--skip-blender", action="store_true", help="仅下载原始 .glb，不执行 Blender 自动减面优化")
    args = parser.parse_args()

    image_path = Path(args.image)
    if not image_path.is_absolute():
        image_path = (ROOT_DIR / image_path).resolve()
    if not image_path.exists():
        print(f"[ERROR] 找不到参考图: {image_path}", file=sys.stderr)
        sys.exit(1)

    env = load_dotenv(ENV_PATH)
    tripo_key = env.get("TRIPO_API_KEY", "").strip()
    meshy_key = env.get("MESHY_API_KEY", "").strip()

    provider = args.provider
    if provider == "auto":
        if tripo_key:
            provider = "tripo"
        elif meshy_key:
            provider = "meshy"
        else:
            print(
                "[ERROR] 未在 .env 中检测到 API Key。\n"
                "请先复制 .env.example 为 .env，并填入 TRIPO_API_KEY（推荐）或 MESHY_API_KEY。",
                file=sys.stderr,
            )
            sys.exit(1)

    out_name = args.out or ("flagship_hero.glb" if args.role == "flagship" else "escort_hero.glb")
    raw_name = out_name.replace(".glb", "_raw.glb")
    out_raw_glb = PUBLIC_MODELS_DIR / raw_name

    if provider == "tripo":
        if not tripo_key:
            raise RuntimeError("已指定 --provider tripo，但 .env 中未填写 TRIPO_API_KEY")
        generate_via_tripo(image_path, tripo_key, out_raw_glb)
    else:
        if not meshy_key:
            raise RuntimeError("已指定 --provider meshy，但 .env 中未填写 MESHY_API_KEY")
        generate_via_meshy(image_path, meshy_key, out_raw_glb)

    if not args.skip_blender:
        run_blender_optimize(out_raw_glb, args.role, out_name, args.yaw_deg, env)


if __name__ == "__main__":
    main()
