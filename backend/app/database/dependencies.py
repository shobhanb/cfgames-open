from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from .core import get_async_session

# Function scope closes the dependency before the response is sent, so a failed
# commit is reported to the client and the commit finishes before the response.
db_dependency = Annotated[
    AsyncSession,
    Depends(get_async_session, use_cache=True, scope="function"),
]
