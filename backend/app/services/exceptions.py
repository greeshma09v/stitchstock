class ServiceError(Exception):
    """Base domain exception raised by shared services (used by REST and MCP layers)."""

    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


class NotFoundError(ServiceError):
    def __init__(self, detail: str = "Resource not found"):
        super().__init__(status_code=404, detail=detail)


class ConflictError(ServiceError):
    def __init__(self, detail: str = "Resource conflict"):
        super().__init__(status_code=409, detail=detail)


class DomainValidationError(ServiceError):
    def __init__(self, detail: str = "Validation error"):
        super().__init__(status_code=400, detail=detail)
