// Jenkinsfile: declarative CI pipeline for the campus-notes web application
// Activity 13 and 14

pipeline {
    // Default agent: any Jenkins agent that has the Docker CLI
    agent any

    options {
        // Abort a hung build after 20 minutes
        timeout(time: 20, unit: 'MINUTES')

        // Never run two builds of this job at the same time
        disableConcurrentBuilds()

        // Keep only the last 20 builds
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    // Poll Git every ~2 minutes
    triggers {
        pollSCM('H/2 * * * *')
    }
    environment {
        // Local, lab-only image tag for this build
        IMAGE = "campus-notes:ci-${env.BUILD_NUMBER}"

        // Requested release-style name, built locally and removed during cleanup
        RELEASE_IMAGE = "campus-notes-sabato:v1.0.0"

        // Private, internal-only Docker network
        CI_NET = "cn-ci-${env.BUILD_NUMBER}"

        // Name of the application container
        APP = "cn-app-${env.BUILD_NUMBER}"
    }

    stages {
        stage('Checkout') {
            steps {
                // Fetch the commit that triggered this build
                checkout scm

                // Record exactly which commit is being built
                sh 'git log --oneline -1'
            }
        }

        stage('Install dependencies') {
            // Run this stage inside Node.js 24
            agent {
                docker {
                    image 'node:24-slim'
                    args '-u root'
                    reuseNode true
                }
            }
            environment {
                // Keep npm cache inside the workspace
                npm_config_cache = "${WORKSPACE}/.npm"
            }

            steps {
                // Show tool versions
                sh 'node --version && npm --version'

                // Install dependencies
                sh 'npm ci --no-audit --no-fund'

                // Check JavaScript syntax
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
                    # Create an internal-only network
                    docker network create --internal "$CI_NET"

                    # Start application without publishing a host port
                    docker run -d --name "$APP" --network "$CI_NET" --network-alias campusnotes \
                        -e JWT_SECRET=ci-only-test-secret-at-least-32-bytes-long "$IMAGE"

                    # Evidence 1: no published ports
                    test -z "$(docker port "$APP")" && echo "OK: no published ports"

                    # Evidence 2: network is internal
                    docker network inspect -f 'Internal={{.Internal}}' "$CI_NET"

                    # Evidence 3: container cannot reach the internet
                    if docker run --rm --network "$CI_NET" curlimages/curl:8.10.1 \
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
                    # Test the health endpoint from the private network
                    docker run --rm --network "$CI_NET" curlimages/curl:8.10.1 \
                        -fsS --retry 20 --retry-delay 1 --retry-all-errors \
                        http://campusnotes:3000/health
                '''
            }
        }

        stage('Integration tests') {
            steps {
                sh '''
                    docker run --rm --network "$CI_NET" \
                        -v "$WORKSPACE:/workspace" -w /workspace \
                        -e BASE_URL=http://campusnotes:3000 \
                        -e EXPECT_SECURE_COOKIE=true \
                        -e ARCHIVE_PATH=/workspace/archives/itl-do801-course-materials.zip \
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
            // Clean up whether the build passed or failed
            sh '''
                docker rm -f "$APP" >/dev/null 2>&1 || true
                docker network rm "$CI_NET" >/dev/null 2>&1 || true
                docker image rm "$IMAGE" >/dev/null 2>&1 || true
                docker image rm "$RELEASE_IMAGE" >/dev/null 2>&1 || true
            '''
            junit testResults: 'unit-results.xml,integration-results.xml', allowEmptyResults: true
        }

        failure {
            echo 'Pipeline failed. Read which stage failed before changing anything.'
        }
    }
}
