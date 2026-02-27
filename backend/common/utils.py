def bool_from_string(value: str, default: bool = False):
    if value is None:
        return default
    return value.strip().lower() in {'1', 'true', 'yes', 'on'}
