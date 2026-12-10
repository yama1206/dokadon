"""Studio routes for the boss project editor."""
from shutil import copyfile
from uuid import uuid4

from PIL import Image
import boss_projects as projects
import content


def registration_options(read):
    metadata = content.metadata()
    keys = dict.fromkeys(key for stage in metadata['stages'].values() for key in stage['bossMaterials'])
    options = []
    for key in keys:
        path = projects.GAME / key / 'boss.json'
        saved = read(path) if path.is_file() else None
        options.append({'id': key, 'name': metadata['enemies'][key],
                        'registered': saved is not None,
                        'revision': str(path.stat().st_mtime_ns) if saved is not None else ''})
    return options


def register_model(data, jobs, read, token):
    target = next((row for row in registration_options(read) if row['id'] == data['enemy']), None)
    if target is None:
        raise ValueError('既存のボスを選んでください')
    if data.get('revision') != target['revision']:
        raise ValueError('登録内容が更新されました。選び直してください')
    if target['registered'] and data.get('replace') is not True:
        raise ValueError('既存の3Dモデルを差し替えるには確認が必要です')
    key = token(data['job'])
    source_dir = jobs / key
    job = read(source_dir / 'job.json')
    if job['status'] != 'done' or job['part'] != 'boss' or job.get('bossComponent'):
        raise ValueError('生成済みの全身ボスを選んでください')
    source = source_dir / 'armor.glb'
    with source.open('rb') as file:
        if file.read(4) != b'glTF':
            raise ValueError('モデルを開けません')
    folder = projects.GAME / target['id']
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / 'boss.json'
    release = uuid4().hex
    name = f'model_{release}.glb'
    copyfile(source, folder / name)
    if target['registered']:
        copyfile(path, folder / f'previous_{release}.json')
    projects.save_json(path, {'version': 1, 'enemy': target['id'], 'name': target['name'], 'skinnedModel': name})
    return {**target, 'registered': True}


def post(action, data, *, assets, jobs, read, token, insert):
    if action == 'suggest':
        with Image.open(assets / (token(data['image']) + '.png')) as image:
            return projects.suggest(image.convert('RGBA'), data['regions'])
    if action == 'save':
        return projects.save(data, assets, jobs, read, token)
    project = read(projects.PROJECTS / (token(data['id']) + '.json'))
    if data['revision'] != project['revision']:
        raise ValueError('別の端末で更新されました。保存済み一覧から開き直してください')
    if action in ('publish', 'trial'):
        if project['enemy'] not in content.metadata()['enemies']:
            raise ValueError('ゲームに存在する敵IDを指定してください')
        return projects.publish(project, jobs, trial=action == 'trial')
    if action == 'generate':
        part = next((part for part in project['parts'] if part['id'] == data['part']), None)
        if project['template'] or not part or part['pending']:
            raise ValueError('生成する部位を確認してください')
        images = {**project['images'], **part.get('images', {})}
        if set(images) != set(projects.BOSS_VIEWS) or set(part['crops']) != set(projects.BOSS_VIEWS):
            raise ValueError('この部位の正面・真横・背面・真上を指定してください')
        views = {view: {'image': image, 'box': part['crops'][view]}
                 for view, image in images.items()}
        seed = 20261207
        if part['job']:
            seed = (read(jobs / part['job'] / 'job.json')['seed'] + 1) % 2**32
        job = insert({'seed': seed, 'name': project['name'] + ' / ' + part['name'], 'mode': 'multiview',
                      'parts': [{'part': 'boss', 'views': views}]}, model_part='boss', boss_crop=True)[0]
        part['pending'] = job['id']
        return projects.save(project, assets, jobs, read, token)
    raise ValueError('操作が無効です')

