import secrets
from typing import Annotated

from fastapi import Depends

from app.exceptions import unauthorised_exception
from app.settings import auth_settings

from .core import api_key_scheme

#
# API Key Auth
#


async def verify_admin_api_key(key: str = Depends(api_key_scheme)) -> bool:
    expected = auth_settings.admin_api_key
    # Compare bytes so a non-ASCII header is rejected instead of raising TypeError.
    if not expected or not secrets.compare_digest(
        key.encode("utf-8"), expected.encode("utf-8")
    ):
        raise unauthorised_exception("Invalid API key")
    return True


#
# Dependencies
#
api_key_admin_dependency = Annotated[bool, Depends(verify_admin_api_key)]
