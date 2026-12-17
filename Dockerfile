
FROM node:20-slim

WORKDIR /app

# Copy dependency information
COPY package.json ./

# Install production dependencies
RUN npm install --omit=dev

# Copy application files
COPY . .

# Create persistent data directory
RUN mkdir -p /app/data

# Application port
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
