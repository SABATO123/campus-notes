// Jenkinsfile: declarative CI pipeline for the campus-notes web application
// Activity 13 and 14

pipeline {
    agent any

    options {
        timeout(time: 20, unit: 'MINUTES')
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    triggers {
        pollSCM('H/2 * * * *')
    }

    environment {
        IMAGE = "campus-notes:ci-${env.BUILD_NUMBER}"
        RELEASE_IMAGE = "campus-notes-sabato:v1.0.0"
        CI_NET = "cn-ci-${env.BUILD_NUMBER}"
        APP = "cn-app-${env.BUILD_NUMBER}"
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                sh 'git log --oneline -1'
            }
        }

        stage('Install dependencies') {
            agent {
                docker {
                    image 'node:24-slim'
                    args '-u root'
                    reuseNode true
                }
            }

            environment {
                npm_config_cache = "${WORKSPACE}/.npm"
            }

            steps {
                sh 'node --version && npm --version'
                sh 'npm ci --no-audit --no-fund'
                sh 'for f in src/*.js; do node --check "$f"; done'
            }
        }

        stage('Unit tests') {
            agent {
                docker {
                    image 'node:24-slim'
                    args '-u root'
                    reuseNode true
                }
            }

            steps {
                sh 'npm test -- --test-reporter=junit --test-reporter-destination=unit-results.xml'
            }
        }

        stage('Build image') {
            steps {
                sh 'docker build --pull -t "$IMAGE" -t "$RELEASE_IMAGE" .'
            }
        }

        stage('Provision isolated network') {
            steps {
                sh '''
                    docker network create --internal "$CI_NET"

                    docker run -d --name "$APP" \
                        --network "$CI_NET" \
                        --network-alias campusnotes \
                        -e JWT_SECRET=ci-only-test-secret-at-least-32-bytes-long \
                        "$IMAGE"

                    test -z "$(docker port "$APP")" \
                        && echo "OK: no published ports"

                    docker network inspect -f 'Internal={{.Internal}}' "$CI_NET"

                    if docker run --rm --network "$CI_NET" \
                        curlimages/curl:8.10.1 \
                        -sS -m 5 -o /dev/null https://github.com; then
                        echo "ERROR: $CI_NET has outbound access"
                        exit 1
                    fi

                    echo "OK: no outbound access from $CI_NET"
                '''
            }
        }

        stage('Smoke test') {
            steps {
                sh '''
                    docker run --rm --network "$CI_NET" \
                        curlimages/curl:8.10.1 \
                        -fsS --retry 20 --retry-delay 1 --retry-all-errors \
                        http://campusnotes:3000/health
                '''
            }
        }

        stage('Integration tests') {
            steps {
                sh '''
                    docker run --rm --network "$CI_NET" \
                        --volumes-from "$(hostname)" \
                        -w "$WORKSPACE" \
                        -e BASE_URL=http://campusnotes:3000 \
                        -e EXPECT_SECURE_COOKIE=true \
                        -e ARCHIVE_PATH="$WORKSPACE/archives/itl-do801-course-materials.zip" \
                        node:24-slim node --test \
                        --test-reporter=junit \
                        --test-reporter-destination=integration-results.xml \
                        integration/endpoints.it.js
                '''
            }
        }
    }

    post {
        always {
            sh '''
                docker rm -f "$APP" >/dev/null 2>&1 || true
                docker network rm "$CI_NET" >/dev/null 2>&1 || true
                docker image rm "$IMAGE" >/dev/null 2>&1 || true
                docker image rm "$RELEASE_IMAGE" >/dev/null 2>&1 || true
            '''

            junit testResults: 'unit-results.xml,integration-results.xml',
                allowEmptyResults: true
        }

        failure {
            echo 'Pipeline failed. Read which stage failed before changing anything.'
        }
    }
}