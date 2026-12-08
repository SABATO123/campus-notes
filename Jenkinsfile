
pipeline {
    agent {
        docker {
            image 'node:24-slim'
            args '-u root'
        }
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install Dependencies') {
            steps {
                sh 'npm ci'
            }
        }

        stage('Run Tests') {
            steps {
                sh 'npm test'
            }
        }

        stage('Application Verification') {
            steps {
                sh 'node --version'
                sh 'npm --version'
            }
        }
    }
}
