from django.core import signing

WS_TOKEN_SALT = "queueflow.ws"
WS_TOKEN_MAX_AGE = 60  # секунд: токен нужен только чтобы открыть соединение


def make_ws_token(user):
    return signing.dumps({"uid": user.pk}, salt=WS_TOKEN_SALT)


def read_ws_token(token):
    """Возвращает id пользователя или None, если токен неверный или просрочен."""
    try:
        data = signing.loads(token, salt=WS_TOKEN_SALT, max_age=WS_TOKEN_MAX_AGE)
    except signing.BadSignature:  # включает SignatureExpired
        return None
    return data.get("uid") if isinstance(data, dict) else None