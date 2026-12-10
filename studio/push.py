"""Optional Web Push notifications through browser push services."""
import base64
import json
import re
from threading import Lock
from urllib.parse import urlsplit

from pipeline import DATA, save_json

LOCK = Lock()
KEY = DATA / 'push-key.pem'
SUBSCRIPTIONS = DATA / 'push-subscriptions.json'


def public_key():
    from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
    from py_vapid import Vapid

    with LOCK:
        if not KEY.exists():
            key = Vapid()
            key.generate_keys()
            key.save_key(str(KEY))
        key = Vapid.from_file(str(KEY))
        raw = key.public_key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
        return base64.urlsafe_b64encode(raw).decode().rstrip('=')


def read_subscriptions():
    return json.loads(SUBSCRIPTIONS.read_text(encoding='utf-8')) if SUBSCRIPTIONS.exists() else {}


def subscribe(data, subject='https://localhost'):
    endpoint = data['endpoint']
    url = urlsplit(endpoint)
    host = url.hostname or ''
    if (len(endpoint) > 4096 or url.scheme != 'https' or url.netloc != host
            or not (host in ('fcm.googleapis.com', 'updates.push.services.mozilla.com')
                    or host.endswith(('.push.apple.com', '.notify.windows.com')))):
        raise ValueError('このブラウザーの通知サービスには対応していません')
    subscription = None
    if data.get('enabled'):
        keys = {name: data['keys'][name] for name in ('p256dh', 'auth')}
        for name, size in [('p256dh', 87), ('auth', 22)]:
            if not re.fullmatch(r'[A-Za-z0-9_-]{%d}' % size, keys[name]):
                raise ValueError('通知の登録情報が無効です')
        subscription = {'endpoint': endpoint, 'keys': keys, 'subject': subject}
    with LOCK:
        rows = read_subscriptions()
        if subscription:
            if len(rows) >= 32 and endpoint not in rows:
                raise ValueError('通知の登録数が上限に達しました')
            rows[endpoint] = subscription
        else:
            rows.pop(endpoint, None)
        save_json(SUBSCRIPTIONS, rows)


def send_batch(batch, done, failed):
    if not SUBSCRIPTIONS.exists():
        return
    from pywebpush import WebPushException, webpush

    with LOCK:
        rows = read_subscriptions()
    for endpoint, subscription in rows.items():
        try:
            webpush(
                subscription_info=subscription, vapid_private_key=str(KEY),
                vapid_claims={'sub': subscription['subject']},
                data=json.dumps({'batch': batch, 'done': done, 'failed': failed}),
                ttl=86400, timeout=10,
            )
        except WebPushException as error:
            if error.response is not None and error.response.status_code in (404, 410):
                subscribe({'endpoint': endpoint, 'enabled': False})
            else:
                print('Studio Web Push: delivery failed', flush=True)
        except OSError:
            print('Studio Web Push: connection failed', flush=True)
