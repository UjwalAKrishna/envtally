from os import environ

DATABASE_URL = environ["DATABASE_URL"]
REDIS_URL = environ.get("REDIS_URL", "redis://localhost:6379")
LOG_LEVEL = environ.get("LOG_LEVEL", "info")
