"""Depth-tested texture projection for whole bosses."""
import numpy as np


def depth_buffer(points, resolution):
    depth = np.full((resolution, resolution), -np.inf)
    for face in points:
        xy = face[:, :2] * (resolution - 1)
        x0, y0 = np.floor(xy.min(axis=0)).astype(int)
        x1, y1 = np.ceil(xy.max(axis=0)).astype(int)
        ax, ay = xy[1] - xy[0]
        bx, by = xy[2] - xy[0]
        determinant = ax * by - ay * bx
        if abs(determinant) < 1e-6:
            continue
        yy, xx = np.ogrid[y0:y1+1, x0:x1+1]
        dx, dy = xx - xy[0, 0], yy - xy[0, 1]
        u = (dx * by - dy * bx) / determinant
        v = (ax * dy - ay * dx) / determinant
        inside = (u >= 0) & (v >= 0) & (u + v <= 1)
        z = face[0, 2] + u * (face[1, 2] - face[0, 2]) + v * (face[2, 2] - face[0, 2])
        region = depth[y0:y1+1, x0:x1+1]
        np.maximum(region, np.where(inside, z, -np.inf), out=region)
    return depth


def visible_projections(mesh, xyz, available, front_min_depth=None):
    faces = np.clip(xyz.reshape(-1, 3, 3), 0, 1)
    best = np.full(len(faces), .08)
    selected = np.full(len(faces), '', dtype='<U5')
    u_coordinates = np.zeros((len(faces), 3))
    v_coordinates = np.zeros_like(u_coordinates)
    resolution = 192
    views = (
        ('front', 0, 1, 2, 1, False),
        ('side', 2, 1, 0, 1, True),
        ('side', 2, 1, 0, -1, True),
        ('back', 0, 1, 2, -1, True),
        ('top', 0, 2, 1, 1, False),
    )
    for view, horiz, vert, direction, sign, flip in views:
        if view not in available:
            continue
        u = 1-faces[..., horiz] if flip else faces[..., horiz]
        v = faces[..., vert]
        projected = np.stack((u, v, faces[..., direction]*sign), axis=-1)
        depth = depth_buffer(projected, resolution)
        samples = (projected + projected.mean(axis=1, keepdims=True)) * .5
        pixel = np.rint(samples[..., :2]*(resolution-1)).astype(int)
        z = depth[pixel[..., 1], pixel[..., 0]]
        visible = (samples[..., 2] >= z-.02).mean(axis=1)
        score = mesh.face_normals[:, direction] * sign * visible
        if view == 'top':
            score *= 1.15
        use = (visible >= 2/3) & (score > best)
        if view == 'front' and front_min_depth is not None:
            use &= projected[..., 2].mean(axis=1) >= front_min_depth
        best[use] = score[use]
        selected[use] = view
        u_coordinates[use] = u[use]
        v_coordinates[use] = v[use]
    return selected, u_coordinates.ravel(), v_coordinates.ravel()
