#!/usr/bin/env python3
"""summarize-tool — JSON-RPC over stdio 的规则驱动笔记总结工具。

Usage: python summarize_tool.py
通信: stdin 逐行读取 JSON-RPC request，stdout 写入 JSON-RPC response。
"""

import json
import sys
import re
from typing import Any

# ── 规则引擎：关键词 → 类别 ─────────────────────────────────────────────
CATEGORY_RULES = [
    ("开发", re.compile(r"bug|修复|开发|代码|部署|上线|重构|测试|接口|功能|提交|发布|环境|编译|报错|调试", re.I)),
    ("协作", re.compile(r"沟通|设计|会议|客户|follow\s*up|讨论|需求|评审|对齐|周会|汇报|对接", re.I)),
    ("内容准备", re.compile(r"workshop|准备|提纲|内容|ppt|文档|分享|方案|材料|规划|计划|TODO", re.I)),
]

FALLBACK_CATEGORY = "其他"

# 总结输出模板
TEMPLATES = {
    "none": "暂无笔记。",
    "single_category": "当前共有 {count} 条待处理事项，全部属于{category}。",
    "multi_category": "当前共有 {count} 条待处理事项，主要集中在{first}、{second}和{third}。",
    "one_note": "你有一条笔记：「{content}」。",
}


# ── 规则引擎核心 ───────────────────────────────────────────────────────
def classify(note: str) -> str:
    """对单条笔记做关键词归类。"""
    for category, pattern in CATEGORY_RULES:
        if pattern.search(note):
            return category
    return FALLBACK_CATEGORY


def generate_summary(notes: list[str]) -> str:
    """基于规则对笔记列表生成简短总结文本。"""
    count = len(notes)

    if count == 0:
        return TEMPLATES["none"]

    if count == 1:
        return TEMPLATES["one_note"].format(content=notes[0])

    # 统计类别分布
    from collections import Counter
    dist: Counter[str] = Counter(classify(n) for n in notes)
    ranked = [cat for cat, _ in dist.most_common()]

    if len(ranked) == 1:
        return TEMPLATES["single_category"].format(count=count, category=ranked[0])

    first, second = ranked[0], ranked[1]
    third = ranked[2] if len(ranked) >= 3 else second
    return TEMPLATES["multi_category"].format(
        count=count, first=first, second=second, third=third,
    )


# ── JSON-RPC 处理 ───────────────────────────────────────────────────────
TOOL_DESCRIPTION = {
    "name": "summarize-tool",
    "description": "基于规则的关键词匹配，对笔记列表生成简短总结。",
    "input": {
        "type": "object",
        "properties": {
            "notes": {
                "type": "array",
                "items": {"type": "string"},
                "description": "用户已保存的笔记列表",
            }
        },
        "required": ["notes"],
    },
}

VERSION = "1.0.0"


def handle_request(request: dict[str, Any]) -> dict[str, Any]:
    """路由 JSON-RPC 请求到对应方法。"""
    method = request.get("method", "")
    req_id = request.get("id")

    if method == "describe":
        return _ok(req_id, TOOL_DESCRIPTION)

    if method == "invoke":
        args = request.get("params", {}).get("arguments", {})
        notes = args.get("notes", [])
        if not isinstance(notes, list):
            return _ok(req_id, {"success": False, "error": "Invalid params: 'notes' must be an array"})
        summary = generate_summary(notes)
        return _ok(req_id, {"success": True, "data": {"summary": summary}})

    return _err(req_id, -32601, f"Method not found: {method}")


def _ok(req_id: Any, result: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def _err(req_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


# ── Main: stdio 事件循环 ────────────────────────────────────────────────
def main() -> None:
    # 启动时不输出额外信息，确保 stdout 只输出 JSON-RPC response
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            request = json.loads(line)
        except json.JSONDecodeError:
            response = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
        else:
            response = handle_request(request)
        sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
