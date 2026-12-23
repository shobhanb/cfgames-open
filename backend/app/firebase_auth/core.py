import firebase_admin

SERVICE_ACCOUNT_KEY_FILE = "firebase_service_account_key.json"


def initialize_firebase() -> None:
    """Connect to Firebase. Without the key file nobody could sign in, so this stops the API from starting."""
    firebase_admin.initialize_app(credential=firebase_admin.credentials.Certificate(SERVICE_ACCOUNT_KEY_FILE))
