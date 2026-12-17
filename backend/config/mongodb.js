import mongoose from 'mongoose'
import dns from 'dns'

// Fix DNS resolution issues on some local networks.
// Not needed (and not used) on Vercel.
if (!process.env.VERCEL) {
    dns.setServers(['8.8.8.8', '8.8.4.4'])
}

// One shared connection. On Vercel the server starts again for many requests,
// so we reuse the connection if it is already open instead of opening a new one each time.
let connecting = null

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) return mongoose.connection

    if (!connecting) {
        connecting = mongoose
            .connect(process.env.MONGODB_URI, {
                serverSelectionTimeoutMS: 10000,
                socketTimeoutMS: 45000,
                retryWrites: true,
                w: 'majority',
            })
            .then((conn) => {
                console.log('DB connected successfully')
                return conn
            })
            .catch((error) => {
                connecting = null // allow the next request to try again
                console.log('DB connection error:', error.message)
                throw error
            })
    }

    return connecting
}

export default connectDB