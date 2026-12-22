# LibreOffice behind a small HTTP server, for hosts that can't install it (Vercel)
FROM node:26-trixie-slim

# Backports has the same LibreOffice version we develop with
RUN echo "deb http://deb.debian.org/debian trixie-backports main" > /etc/apt/sources.list.d/backports.list \
  && apt-get update \
  && apt-get install -y --no-install-recommends -t trixie-backports \
    libreoffice-writer-nogui \
  && apt-get install -y --no-install-recommends \
    fontconfig \
    fonts-crosextra-caladea \
    fonts-crosextra-carlito \
    fonts-croscore \
    fonts-dejavu-core \
    fonts-liberation \
    fonts-noto-color-emoji \
    fonts-noto-core \
    fonts-opensymbol \
    fonts-urw-base35 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY server.mjs ./

# A ready profile saves LibreOffice its slow first start
RUN echo "Ready" > /tmp/warm.txt \
  && soffice -env:UserInstallation=file:///app/profile --headless --norestore \
    --convert-to pdf --outdir /tmp /tmp/warm.txt \
  && test -s /tmp/warm.pdf \
  && rm /tmp/warm.* \
  && chown -R node:node /app

USER node
EXPOSE 80
CMD ["node", "server.mjs"]
