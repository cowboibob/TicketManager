# Use a lightweight Nginx web server to serve the static frontend files
FROM nginx:alpine

# Copy all application files to Nginx's default public directory
COPY . /usr/share/nginx/html

# Expose port 80 for the web server
EXPOSE 80

# Start Nginx in the foreground
CMD ["nginx", "-g", "daemon off;"]
