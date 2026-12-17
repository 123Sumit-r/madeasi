FROM python:3.12-alpine@sha256:cacea6413405af7efdaae645a67f890109dc8a3b5f138162491a2e56e87306a8
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt constraints-linux.txt ./
RUN pip install --no-cache-dir -r requirements.txt -c constraints-linux.txt
ARG BETA_RUNTIME=false
RUN if [ "$BETA_RUNTIME" = "true" ]; then python -m pip uninstall -y pip; fi
COPY app ./app
RUN adduser -D -u 10001 aiuser
USER 10001
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
