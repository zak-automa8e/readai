# Use the official Node.js runtime as base image
FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install required tools (poppler for PDF thumbnailing, ffmpeg for Opus clips, curl for healthcheck)
RUN apk add --no-cache poppler-utils ffmpeg curl

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy application code
COPY . .

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3001/api/health || exit 1

# Start the application
CMD ["npm", "start"]
