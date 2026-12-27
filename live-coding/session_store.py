"""Small compatibility layer around the upstream file session store."""
import re
from datetime import datetime
from picoagents.webui._session_store import FileSessionStore
class LocalSessionStore(FileSessionStore):
    def _get_path(self,session_id):
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',session_id):raise ValueError('Invalid session identifier')
        return super()._get_path(session_id)
    async def get(self,session_id):
        context=await super().get(session_id)
        if context and isinstance(context.metadata.get('last_activity'),str):context.metadata['last_activity']=datetime.fromisoformat(context.metadata['last_activity'])
        return context
