// Throw one of these from any controller; the central error handler turns it
// into a JSON response with this status code and message.
export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
    this.expose = true // safe to show this message to the user
  }
}

export const badRequest = (message) => new HttpError(400, message)
export const unauthorized = (message = "Not authorized") => new HttpError(401, message)
export const forbidden = (message = "Access denied") => new HttpError(403, message)
export const notFound = (message = "Not found") => new HttpError(404, message)
export const conflict = (message) => new HttpError(409, message)
