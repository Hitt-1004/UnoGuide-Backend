FROM node:18-alpine

WORKDIR /uno-guide-backend

COPY package*.json ./

RUN npm install

COPY . ./

EXPOSE 8000

CMD [ "npm", "start" ]