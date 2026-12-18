"""Unit 04 Quick Preflight Validator — Howard-supplied, 2026-12-18.

Headless Blender / CI preflight: first mesh object, evaluated
depsgraph, tri count via polygon fan, dimensions rounded 4dp,
origin_at_zero within 1e-4, pass_lod0 35000-65000, JSON report,
to_mesh_clear. Reconstructed faithfully from Howard's paste
(complete through to_mesh_clear()).

Limits, honestly: checks tri budget + origin only. Manifold,
normals, UV and texture invariants are not yet covered.
Usage: blender -b <file.blend> --python scripts/validate-asset.py
"""
import bpy
import json
import sys


def main():
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh_obj = None
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            mesh_obj = obj
            break
    if mesh_obj is None:
        print(json.dumps({"pass_lod0": False, "error": "no mesh object in scene"}))
        return 1

    evaluated = mesh_obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    try:
        tri_count = sum(max(0, len(poly.vertices) - 2) for poly in mesh.polygons)
        dimensions = [round(float(d), 4) for d in mesh_obj.dimensions]
        origin = mesh_obj.location
        origin_at_zero = all(abs(float(c)) <= 1e-4 for c in origin)
        report = {
            "object": mesh_obj.name,
            "tri_count": tri_count,
            "dimensions_m": dimensions,
            "origin_at_zero": origin_at_zero,
            "pass_lod0": 35000 <= tri_count <= 65000 and origin_at_zero,
            "ok": 35000 <= tri_count <= 65000 and origin_at_zero,
        }
        print(json.dumps(report, indent=2))
        return 0 if report["ok"] else 2
    finally:
        evaluated.to_mesh_clear()


if __name__ == "__main__":
    sys.exit(main())
