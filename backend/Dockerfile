FROM eclipse-temurin:17-jdk AS build
WORKDIR /workspace
COPY pom.xml ./
COPY src ./src
RUN apt-get update && apt-get install -y maven && mvn clean package -DskipTests

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /workspace/target/letter-portal-1.0.0.jar app.jar
RUN mkdir -p /data/uploads
EXPOSE 8080
ENV UPLOAD_DIR=/data/uploads
ENTRYPOINT ["java", "-jar", "app.jar"]
