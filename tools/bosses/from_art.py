"""絵から生成した形（raw.glb）に色と骨を付けて、コードで作った仮のモデルと入れ替える。

  python tools/bosses/from_art.py 作業フォルダー mole [cave_bat …] [--out 出力先]

作業フォルダー/<ID>/ に raw.glb と front.png・side.png・back.png（背景は透明）を置く。side.png は右向き。
骨の名前と動きは stage*.py の物をそのまま使い、位置だけを art_rigs.json で絵に合わせる。
必要な物：numpy scipy Pillow trimesh fast-simplification xatlas
"""
import argparse, importlib, json, re, sys
from pathlib import Path
import numpy as np
import trimesh, fast_simplification, xatlas
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'armor-parts')]; sys.dont_write_bytecode = True
from raster import raster
from reg import register
import motions, art_extras

S = 1024 # 絵と輪郭を比べる大きさ
VIEWS = {'front': ('front', (1, 0, 0), (0, 0, 1)), 'back': ('back', (-1, 0, 0), (0, 0, -1)),
         'left': ('side', (0, 0, 1), (-1, 0, 0)), 'right': ('side', (0, 0, 1), (1, 0, 0))} # 絵・絵の右向き・見る側
RIGS = json.loads((HERE/'art_rigs.json').read_text(encoding='utf-8'))


def normals(V, F):
    """同じ場所の点はまとめて、なめらかな面の向きを出す"""
    _, same = np.unique(np.round(V, 5), axis=0, return_inverse=True); same = same.ravel()
    face = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); N = np.zeros((same.max()+1, 3))
    for k in range(3): np.add.at(N, same[F[:, k]], face)
    return (N/(np.linalg.norm(N, axis=1, keepdims=True)+1e-12))[same]


def shape(path, target, turn=0, keep=.004, wall=None, mirror=0):
    """小さな切れ端を捨て、面を減らす。turn：正面を +z に向ける角度"""
    m = trimesh.load(path, force='mesh', process=False); m.merge_vertices(merge_tex=True, merge_norm=True)
    V, F = np.asarray(m.vertices, float), np.asarray(m.faces); e = np.concatenate([F[:, :2], F[:, 1:]])
    label = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(V),)*2), directed=False)[1][F[:, 0]]
    count = np.bincount(label); F = F[count[label] > keep*count.max()]; used, F = np.unique(F, return_inverse=True); V, F = V[used], F.reshape(-1, 3); before = len(F)
    if mirror: # 片側だけ崩れた時は、よい側（-1 か 1）を写して左右をそろえる
        used, f = np.unique(F[(V[F][..., 0]*mirror > 0).any(1)], return_inverse=True); v, f = V[used], f.reshape(-1, 3); v[v[:, 0]*mirror < 0, 0] = 0; V, F = np.vstack([v, v*[-1, 1, 1]]), np.vstack([f, f[:, ::-1]+len(v)])
        m = trimesh.Trimesh(V, F, process=False); m.merge_vertices(); V, F = np.asarray(m.vertices, float), np.asarray(m.faces)
    if wall: V, F = solid(V, F, *wall)
    for hard in (3, 6, 9):
        if len(F) > target*1.05: V, F = fast_simplification.simplify(V.astype(np.float32), F.astype(np.int32), target_count=target, agg=hard)
    a = np.radians(turn); V = np.asarray(V, float)@np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
    print('  面', before, '->', len(F)); return V, np.asarray(F)


def mix_code(V, F, model, rig):
    """生成で崩れた所（cut より後ろ）を捨て、代わりに仮のモデルの部品（code の骨に付いた物）を使う"""
    F = F[V[F][:, :, 2].max(1) > rig['cut']]; used, F = np.unique(F, return_inverse=True); V, F = V[used], F.reshape(-1, 3)
    P, _, _, J, W, f, _ = model.bake(); ids = [b['id'] for b in model.bones]; keep = np.array([any(re.fullmatch(c, i) for c in rig['code']) for i in ids])
    main = J[np.arange(len(P)), W.argmax(1)]; f = f[keep[main[f]].all(1)]; used, f = np.unique(f, return_inverse=True)
    m = trimesh.Trimesh(P[used], f.reshape(-1, 3), process=False); m.merge_vertices(merge_tex=True, merge_norm=True)
    return np.concatenate([V, m.vertices]), np.concatenate([F, np.asarray(m.faces)+len(V)])


def voxels(V, F, r, grid=420):
    """形を格子に写し、r ます太らせて中を埋める"""
    lo, h, pad = V.min(0), np.ptp(V, 0).max()/grid, int(r)+4; T = V[F]; area = np.linalg.norm(np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]), axis=1)
    rng = np.random.default_rng(0); pick = rng.choice(len(F), 6_000_000, p=area/area.sum()); b = rng.random((len(pick), 2)); b[b.sum(1) > 1] = 1-b[b.sum(1) > 1]
    q = np.rint((T[pick, 0]+(T[pick, 1]-T[pick, 0])*b[:, :1]+(T[pick, 2]-T[pick, 0])*b[:, 1:]-lo)/h).astype(int)+pad; g = np.zeros(q.max(0)+pad+1, bool); g[tuple(q.T)] = True
    return nd.binary_fill_holes(nd.distance_transform_edt(~g).astype(np.float32) <= r), (lo, h, pad)


def thick(V, F, r):
    """半径 r の玉が入る太さの所かどうかを答える"""
    full, (lo, h, pad) = voxels(V, F, 1.5, 300); core = nd.distance_transform_edt(full) > r/h+1.5; fat = nd.distance_transform_edt(~core) <= r/h+1.5
    return lambda p: fat[tuple(np.rint((p-lo)/h).astype(int).T+pad)]


def solid(V, F, inner, thick, grid=420):
    """薄い翼の膜は、生成すると表と裏がからみ合って穴だらけになる。格子の上で固めて、1枚の厚みのある面にする。
    inner：体の中心からこの距離までは元の太さのまま。thick：その外側で足す厚み（どちらも全幅に対する割合）"""
    from skimage.measure import marching_cubes
    r = max(2., thick*grid); full, at = voxels(V, F, r, grid); lo, h, pad = at; span = h*grid; d = (nd.distance_transform_edt(full)-nd.distance_transform_edt(~full)).astype(np.float32) # 外側が負
    x = abs((np.arange(full.shape[0])-pad)*h+lo[0]-(lo[0]+V[:, 0].max())/2)/span; t = np.clip((x-inner)/.04, 0, 1); d = nd.gaussian_filter(d, .8)-(r*(1-t*.5))[:, None, None].astype(np.float32)
    v, f, _, _ = marching_cubes(d, 0); v = (v-pad)*h+lo; f = f[:, ::-1] if np.einsum('ij,ij->', np.cross(v[f[:, 1]]-v[f[:, 0]], v[f[:, 2]]-v[f[:, 0]]), v[f[:, 0]]) < 0 else f; return v, f


def drop(V, F, boxes):
    """生成で余分にできた脚などを、左右まとめて根元で切り、切り口をふさぐ。boxes：[体の中心からの距離, z の始まり, z の終わり]"""
    for x, z0, z1 in boxes:
        T = V[F]; F = F[~((abs(T[..., 0]) > x) & (T[..., 2] > z0) & (T[..., 2] < z1)).all(1)]
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); pairs = set(map(tuple, e.tolist())); edge = np.array([(a, b) for a, b in pairs if (b, a) not in pairs]).reshape(-1, 2)
    if not len(edge): return V, F
    group = connected_components(coo_matrix((np.ones(len(edge)), edge.T), shape=(len(V),)*2), directed=False)[1][edge[:, 0]]
    for g in np.unique(group):
        hole = edge[group == g]; F = np.vstack([F, np.column_stack([hole[:, 1], hole[:, 0], np.full(len(hole), len(V))])]); V = np.vstack([V, V[hole[:, 0]].mean(0)])
    return V, F


def picture(path):
    im = np.asarray(Image.open(path).convert('RGBA')).astype(float); ink = im[..., 3] > 127; ys, xs = np.where(ink)
    im[..., :3] = im[tuple(nd.distance_transform_edt(im[..., 3] < 250, return_distances=False, return_indices=True))][..., :3] # 縁に背景の色が混ざらないように
    k = S*.92/max(np.ptp(ys), np.ptp(xs)); crop = Image.fromarray(im.astype(np.uint8)).crop((xs.min(), ys.min(), xs.max()+1, ys.max()+1))
    crop = crop.resize((max(1, round(crop.width*k)), max(1, round(crop.height*k))), Image.LANCZOS); out = Image.new('RGBA', (S, S)); out.paste(crop, ((S-crop.width)//2, (S-crop.height)//2))
    a = np.asarray(out).astype(float); return a[..., :3], a[..., 3] > 127


def paint(V, F, N, UV, folder, size, rig):
    """前・横・後ろの絵を形に写す。見えない所は、近くて向きの似た所の色で埋める"""
    idx, wt = raster((np.stack([UV[:, 0], 1-UV[:, 1]], 1)*size-.5)[F], size); py, px = np.where(idx >= 0); f = F[idx[py, px]]; b = np.column_stack([1-wt[py, px].sum(1), wt[py, px]])
    X, n = np.einsum('ij,ijk->ik', b, V[f]), np.einsum('ij,ijk->ik', b, N[f]); n /= np.linalg.norm(n, axis=1, keepdims=True)+1e-9
    col, tot, span = np.zeros((len(X), 3)), np.zeros(len(X)), np.ptp(V, 0).max(); pics = {}
    for name, (src, right, look) in VIEWS.items():
        right, look = np.array(right, float), np.array(look, float)
        if src not in pics: pics[src] = picture(folder/f'{src}.png')
        im, ink = pics[src]; ys, xs = np.where(ink); u = V@right; ku, kv = np.ptp(xs)/np.ptp(u), np.ptp(ys)/np.ptp(V[:, 1])
        at = lambda p: np.stack([xs.min()+(p@right-u.min())*ku, ys.max()-(p[:, 1]-V[:, 1].min())*kv], 1)
        tri, w2 = raster(at(V)[F], S); seen = tri >= 0; move, was, now = register(nd.binary_closing(seen, iterations=1), ink); print('  ', name, '輪郭の一致', round(float(was), 3), '->', round(float(now), 3), '横/縦の倍率', round(ku/kv, 3))
        depth = np.full((S, S), -1e9); yy, xx = np.where(seen) # いちばん手前の面だけに塗る
        rng = np.random.default_rng(0); area = np.linalg.norm(np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]), axis=1); pick = rng.choice(len(F), 2_000_000, p=area/area.sum()); r = rng.random((len(pick), 2)); r[r.sum(1) > 1] = 1-r[r.sum(1) > 1]
        Q = V[F[pick, 0]]+(V[F[pick, 1]]-V[F[pick, 0]])*r[:, :1]+(V[F[pick, 2]]-V[F[pick, 0]])*r[:, 1:]; q = np.rint(at(Q)).astype(int).clip(0, S-1); np.maximum.at(depth, (q[:, 1], q[:, 0]), Q@look); depth = nd.maximum_filter(depth, 3)
        p = at(X)
        for only, z, *box in rig.get('fold', []): # 絵では手前のえり飾りなどに隠れている所に、z で折り返した先（すぐ後ろの体）の絵を使う：[絵, 折り返す z, |x| の下限, 上限, y の下限, 上限, z の下限, 上限]
            if only == src: lo, hi = np.array(box, float).reshape(3, 2).T; q = np.column_stack([abs(X[:, 0]), X[:, 1:]]); hit = ((q >= lo) & (q <= hi)).all(1); Y = X[hit].copy(); Y[:, 2] = 2*z-Y[:, 2]; p[hit] = at(Y)
        here = np.rint(at(X)).astype(int).clip(0, S-1); clear = np.clip(1.6-(depth[here[:, 1], here[:, 0]]-X@look)/(span*.008), 0, 1)
        inside = nd.distance_transform_edt(ink); near = im[tuple(nd.distance_transform_edt(~ink | (inside < np.minimum(5, .6*nd.maximum_filter(inside, 15))), return_distances=False, return_indices=True))] # 輪郭の線と背景は使わない
        d = [nd.map_coordinates(m, [p[:, 1], p[:, 0]], order=1, mode='nearest') for m in move]; where = [p[:, 1]+d[0], p[:, 0]+d[1]]
        low = rig.get('facing', {}).get(src, .12) # これより横や上を向いた面には、この絵を使わない
        w = np.clip((n@look-low)/(1-low), 0, 1)**3*clear*np.clip(nd.map_coordinates(inside, where, order=1, mode='nearest')/8, .05, 1)
        if src == 'side' and 'wide' in rig: w = w*(abs(X[:, 0]) < rig['wide']) # 体の中心から wide より外（広げた翼）は、前と後ろの絵だけで塗る
        for only, *box in rig.get('skip', []): # 手前の頭や尾が重なって描かれた所には、その絵を使わない。目が二重に写る時も、片方の絵を外す：[絵, |x| の下限, 上限, y の下限, 上限, z の下限, 上限]
            if only == src: lo, hi = np.array(box, float).reshape(3, 2).T; q = np.column_stack([abs(X[:, 0]), X[:, 1:]]); w = w*np.clip(np.maximum(lo-q, q-hi).max(1)/(span*.03), 0, 1) # 境目はぼかす
        col += np.stack([nd.map_coordinates(near[..., k], where, order=1, mode='nearest') for k in range(3)], 1)*w[:, None]; tot += w
    ok = tot > rig.get('sure', .015); col[ok] /= tot[ok, None]
    if 'stray' in rig: # 体の中心から x より外の脚に、別の所の、くすんだ色が写ったら塗り直す（z より前のはさみなどは、そのまま）
        x, vivid, z, *light = rig['stray']; top = col.max(1); ok &= ~((abs(X[:, 0]) > x) & (X[:, 2] < z) & (top-col.min(1) < vivid*top) & (top > (light or [-1])[0])) # light があれば、それより明るい色だけ
    if 'ghost' in rig: # 横の絵で脚の前に重なる手などの黒い色が、脚に写ったら塗り直す：[x の下限, 上限, y の下限, 上限, 明るさ]
        x0, x1, y0, y1, dark = rig['ghost']; ok &= ~((abs(X[:, 0]) > x0) & (abs(X[:, 0]) < x1) & (X[:, 1] > y0) & (X[:, 1] < y1) & (col.max(1) < dark))
    need = ~ok; print('   絵から塗れた所', round(float(ok.mean()), 3))
    if need.any():
        key = np.column_stack([X, n*span*.06]); have = np.where(ok)[0][::3]; far, j = cKDTree(key[have]).query(key[need], k=8, workers=-1); w = 1/(far+span*.004)**2
        col[need] = (col[have][j]*w[..., None]).sum(1)/w.sum(1, keepdims=True)
    for face, *rgb, x0, x1, y0, y1, z0, z1 in rig.get('tint', []): # あごの下など、どの絵にも写らず、となりの羽や花の色で埋まってしまう所を、決めた色で塗る。face より前を向いた面は、絵から塗れていても塗り直す（2 なら塗り直さない）：[face, 赤, 緑, 青, |x| の下限, 上限, y の下限, 上限, z の下限, 上限]
        q = np.column_stack([abs(X[:, 0]), X[:, 1:]]); col[(need | (n[:, 2] > face)) & ((q >= [x0, y0, z0]) & (q <= [x1, y1, z1])).all(1)] = rgb
    for r, x, y, z, *kind in rig.get('tusk', []): # 牙や水晶など細い所と、体の色が互いに写り込んだら塗り直す。半径 r の玉が入らない所を細いと見る（0 なら範囲の全部）
        box = np.where((abs(X[:, 0]) >= x) & (X[:, 1] > y) & (X[:, 2] > z) & (X[:, 1] < (kind[1:2] or [99])[0]) & (X[:, 2] < (kind[2:] or [99])[0]))[0]; thin = ~thick(V, F, r)(X[box]-n[box]*r*.3) if r else np.ones(len(box), bool); c = col[box]
        own = c[:, 1] > 105 if kind else c[:, 0] > c[:, 2]; good = thin & own & (c[:, 1] > kind[0] if kind else c[:, 0] > 130) # kind＝[緑の明るさ, y の上限, z の上限] があれば氷の色、なければ象牙の色
        for a, b in ((thin & ~good, good), (~thin & own, ~thin & ~own)):
            if a.any() and b.any(): col[box[a]] = col[box[b]][cKDTree(X[box[b]]).query(X[box[a]])[1]]
    for limit, *box in rig.get('dark', []): # 暗い所（耳など）に写った明るい色を、同じ範囲の暗い色で塗り直す：[明るさ, |x| の下限, 上限, y の下限, 上限, z の下限, 上限]
        lo, hi = np.array(box, float).reshape(3, 2).T; q = np.column_stack([abs(X[:, 0]), X[:, 1:]]); at = np.where(((q >= lo) & (q <= hi)).all(1))[0]; light = col[at].max(1) > limit
        if light.any() and not light.all(): col[at[light]] = col[at[~light]][cKDTree(X[at[~light]]).query(X[at[light]])[1]]
    col = 255*(col.clip(0, 255)/255)**rig.get('gamma', 1)
    tex, done = np.zeros((size, size, 3)), np.zeros((size, size), bool); tex[py, px] = col; done[py, px] = True
    far, at = nd.distance_transform_edt(~done, return_indices=True); tex = tex[tuple(at)]; tex[far > 12] = col.mean(0) # 使わない所は1色にして、ファイルを軽くする
    return tex.clip(0, 255)/255


def skin(V, F, N, model, rig):
    """仮のモデルの骨の付き方を、骨の位置を合わせてから写し、面に沿ってなじませる"""
    P, n, _, J, W, _, _ = model.bake(); old = np.array([b['at'] for b in model.bones]); ids = [b['id'] for b in model.bones]
    fit = rig.get('fit', 1.); new = old*fit
    for id, at in rig.get('joints', {}).items():
        new[ids.index(id)] = at; from kit import other
        if other(id) != id and other(id) not in rig['joints']: new[ids.index(other(id))] = [-at[0], at[1], at[2]]
    moved = np.zeros_like(P, float)
    for k in range(4): moved += W[:, k:k+1]*((P-old[J[:, k]])*fit+new[J[:, k]])
    full = np.zeros((len(P), len(ids))); np.put_along_axis(full, J.astype(int), W, 1) # 使わない枠は 0 番・重み 0
    for k in range(4): full[np.arange(len(P)), J[:, k]] = np.maximum(full[np.arange(len(P)), J[:, k]], W[:, k])
    span = np.ptp(V, 0).max(); side = .05*span; far, j = cKDTree(np.column_stack([moved, n*side])).query(np.column_stack([V, N*side]), k=6); w = 1/(far+span*.004)**2; w /= w.sum(1, keepdims=True); out = np.einsum('ij,ijk->ik', w, full[j])
    for name, inner, least in rig.get('zones', []): # name の骨は、体の中心から inner m より外（least なら内）だけに効かせる
        bad = (abs(V[:, 0]) < inner) if least else (abs(V[:, 0]) > inner); hit = [i for i, id in enumerate(ids) if re.fullmatch(name, id)]; out[np.ix_(bad, hit)] = 0
    for name, *box in rig.get('hang', []): # 長い髪など、となりの腕や脚につられて動く所を、name の骨に付ける：[|x| の下限, 上限, y の下限, 上限, z の下限, 上限]
        q = np.column_stack([abs(V[:, 0]), V[:, 1:]]); lo, hi = np.array(box, float).reshape(3, 2).T; hit = ((q >= lo) & (q <= hi)).all(1); out[hit] = 0; from kit import other; out[hit, np.where(V[hit, 0] < 0, ids.index(other(name)), ids.index(name))] = 1
    out[out.sum(1) < 1e-6, 0] = 1; out /= out.sum(1, keepdims=True)
    _, same = np.unique(np.round(V, 5), axis=0, return_inverse=True); same = same.ravel(); count = same.max()+1; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = same[np.concatenate([e, e[:, ::-1]])]
    A = coo_matrix((np.ones(len(e)), e.T), shape=(count, count)).tocsr(); A.data[:] = 1; A = diags(1/np.maximum(np.asarray(A.sum(1)).ravel(), 1))@A
    m = np.zeros((count, len(ids))); m[same] = out
    for _ in range(rig.get('smooth', 6)): m = .4*m+.6*(A@m)
    out = m[same]; order = np.argsort(-out, 1)[:, :4]; top = np.take_along_axis(out, order, 1); top[top < .03] = 0; top /= top.sum(1, keepdims=True); order[top == 0] = 0
    pad = 4-order.shape[1]; order, top = np.pad(order, ((0, 0), (0, pad))), np.pad(top, ((0, 0), (0, pad)))
    for b, at in zip(model.bones, new): b['at'] = at; b['radius'] *= fit; b['offset'] = [v*fit for v in b['offset']]
    return order.astype(np.uint8), top.astype(np.float32)


def hold(V, N, UV, J, W, F, image, model, add):
    """持ち物や炎（art_extras.py）を体に足す。絵は、体の絵の下に細い帯を足して入れる"""
    from kit import Model
    size = len(image); m = Model(model.boss, '', '', size//2); m.bones = model.bones; m.detail = getattr(model, 'detail', 1); add(m); v, n, uv, j, w, f, tex = m.bake(); band = size//4
    strip = np.asarray(Image.fromarray((tex*255).round().astype(np.uint8)).resize((size, band), Image.LANCZOS))/255; k = size/(size+band)
    UV = np.vstack([np.column_stack([UV[:, 0], 1-(1-UV[:, 1])*k]), np.column_stack([uv[:, 0], 1-(k+uv[:, 1]*(1-k))])]) # 体の UV は上下が逆
    return np.vstack([V, v]), np.vstack([N, n]), UV, np.vstack([J, j]), np.vstack([W, w]), np.vstack([F, f+len(V)]), np.vstack([image, strip])


def settle(V, J, W, bones, clips, scale):
    """雑魚はゲーム側で足を地面に合わせないので、どの動きでも体のいちばん低い所が地面に着くよう、上下（lift）を書いておく"""
    at_, ids = {b['id']: np.array(b['at'], float) for b in bones}, [b['id'] for b in bones]; pick = np.arange(0, len(V), 6); P = np.c_[V[pick], np.ones(len(pick))]
    def turn(v):
        (a, b, c), I = np.radians(v), np.eye(3); (cx, sx), (cy, sy), (cz, sz) = ((np.cos(q), np.sin(q)) for q in (a, b, c))
        return np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])@np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])@np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    def low(clip, t):
        M = {}
        for b in bones:
            R = np.eye(4); R[:3, :3] = turn(motions.at(clip['tracks'][b['id']], t) if b['id'] in clip['tracks'] else (0, 0, 0)); R[:3, 3] = at_[b['id']]-R[:3, :3]@at_[b['id']]; M[b['id']] = M[b['parent']]@R if b['parent'] else R
        return (np.einsum('nk,nkj,nj->n', W[pick], np.array([M[i][1] for i in ids])[J[pick]], P)).min()
    for clip in clips.values(): n = max(2, round(clip['duration']/.08)); clip['lift'] = [[round(clip['duration']*i/n, 4), round(float(-low(clip, clip['duration']*i/n)*scale), 3)] for i in range(n+1)]


def build(folder, name):
    rig = RIGS[name]; file = next(p for p in sorted(HERE.glob('stage*.py')) if any(b.__name__ == name for b in importlib.import_module(p.stem).BOSSES)); model, clips = getattr(importlib.import_module(file.stem), name)()
    mob = bool(getattr(model, 'mob', 0) or hasattr(model, 'tall')); print(name); V, F = shape(folder/name/'raw.glb', rig.get('tris', 12000), rig.get('turn', 0), rig.get('keep', .004), rig.get('solid'), rig.get('mirror', 0)); low, high = V.min(0), V.max(0)
    axis, length = rig['size']; V = (V-[(low[0]+high[0])/2, low[1], (low[2]+high[2])/2])*(length/(high-low)[axis])+[0, rig.get('up', 0), rig.get('z', 0)]
    if 'drop' in rig: V, F = drop(V, F, rig['drop'])
    if 'crumbs' in rig: # 面を減らしたあとに浮いて残る、ひげなどの切れ端（この面数より小さい物）を捨てる
        same = np.unique(V.round(5), axis=0, return_inverse=True)[1].reshape(-1); f = same[F]; e = np.concatenate([f[:, :2], f[:, 1:]]); part = connected_components(coo_matrix((np.ones(len(e)), e.T), shape=(len(V),)*2), directed=False)[1][f[:, 0]]; F = F[np.bincount(part)[part] >= rig['crumbs']]
    if 'code' in rig: V, F = mix_code(V, F, model, rig)
    keep, F, UV = xatlas.parametrize(V.astype(np.float32), F.astype(np.uint32)); V, F = V[keep], F.astype(int); N = normals(V, F); size = rig.get('texture', 2048 if not mob else 1024)
    image = paint(V, F, N, UV, folder/name, size, rig)
    if 'puff' in rig: # 薄い翼の膜は表と裏が重なってちらつくので、少しだけ離す
        far = abs(V[:, 0]) > rig['wide']; V[far] += N[far]*rig['puff']; N = normals(V, F)
    if 'lower' in rig: # 絵では高く上げている翼を、動きの元になる高さまで下ろす：[付け根の x, 付け根の y, 角度]
        x, y, deg = rig['lower']; t = np.clip((abs(V[:, 0])-x*.7)/(x*.8), 0, 1); a = -np.radians(deg)*t*t*(3-2*t)*(V[:, 1] > y*.62); s = np.sign(V[:, 0]); dx, dy = abs(V[:, 0])-x, V[:, 1]-y
        V = np.column_stack([s*(x+dx*np.cos(a)-dy*np.sin(a)), y+dx*np.sin(a)+dy*np.cos(a), V[:, 2]]); N = normals(V, F)
    if 'stretch' in rig: # 絵では短い尾を、色を塗ってから z0 より後ろだけ伸ばす
        z0, k = rig['stretch']; back = V[:, 2] < z0; V[back, 2] = z0+(V[back, 2]-z0)*k; N = normals(V, F)
    J, W = skin(V, F, N, model, rig)
    ids = np.array([b['id'] for b in model.bones])[J[np.arange(len(V)), W.argmax(1)]] # 触れ合っていて、生成でくっついた所を切り離す
    for a, b in rig.get('apart', []):
        A, B = (np.array([bool(re.fullmatch(r, i)) for i in ids])[F].any(1) for r in (a, b)); F = F[~(A & B)]
    own = len(V) # 持ち物を除いた、体だけの点の数
    if hasattr(art_extras, name): V, N, UV, J, W, F, image = hold(V, N, UV, J, W, F, image, model, getattr(art_extras, name))
    model.bake = lambda: (V.astype(np.float32), N.astype(np.float32), np.column_stack([UV[:, 0], 1-UV[:, 1]]).astype(np.float32), J, W, F.astype(np.uint32), image)
    scale = getattr(model, 'mob', 0) or 1.
    if getattr(model, 'settle', False): settle(V[:own], J[:own], W[:own], model.bones, clips, model.tall[1]/np.ptp(V[:, model.tall[0]]) if hasattr(model, 'tall') else scale)
    model.save(clips, mob, scale)


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter); a.add_argument('folder', type=Path); a.add_argument('names', nargs='+'); a = a.parse_args()
    for name in a.names: build(a.folder, name)
