"""Write the API's OpenAPI schema to a file. Needs no server, Firebase key or database."""

import json
import os
import sys
from pathlib import Path

os.environ.update(
    ENVIRONMENT="test",
    DB_URL="sqlite+aiosqlite:///:memory:",
    ADMIN_API_KEY="unused",
    ADMIN_USER_EMAIL="admin@example.com",
)

from app.main import app

output = Path(sys.argv[1])
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(app.openapi()))
