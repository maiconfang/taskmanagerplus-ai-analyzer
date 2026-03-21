pipeline {
    agent any

    environment {
        AI_PROVIDER = "openai"
        AI_MODEL = "gpt-4o-mini"
        AI_ENABLED = "true"
        AI_BUDGET_CENTS = "500"
        OPENAI_API_KEY = credentials('openai-api-key')
    }

    stages {

        stage('Checkout Repositories') {
            steps {
                dir('tests') {
                    git url: 'https://github.com/maiconfang/taskmanagerplus-tests.git', branch: 'main'
                }
                dir('analyzer') {
                    git url: 'https://github.com/maiconfang/taskmanagerplus-ai-analyzer.git', branch: 'main'
                }
            }
        }

        stage('Install Playwright dependencies') {
            steps {
                dir('tests/ui-tests') {
                    bat 'npm install'
                    bat 'npx playwright install'
                }
            }
        }

        stage('Run Playwright Tests (Chromium only)') {
            steps {
                dir('tests/ui-tests') {
                    bat 'npx playwright test --project=chromium || exit 0'
                }
            }
        }

        stage('Run AI Analyzer') {
            steps {
                dir('analyzer') {
        
                    bat 'npm install'
                    bat 'npm run build'
        
                    // 🔍 DEBUG - verifica se o caminho do report existe
                    bat 'dir ..\\tests\\ui-tests\\reports\\ui'
        
                    withEnv([
                        "BUILD_NUMBER=${env.BUILD_NUMBER}",
                        "GIT_BRANCH=main",
                        "BUILD_URL=${env.BUILD_URL}",
                        "JENKINS_URL=${env.JENKINS_URL}"
                    ]) {
        
                        // 👇 DEBUG AQUI
                        bat 'echo BUILD_NUMBER=%BUILD_NUMBER%'
                        bat 'echo GIT_BRANCH=%GIT_BRANCH%'
                        bat 'echo BUILD_URL=%BUILD_URL%'
                        bat 'echo JENKINS_URL=%JENKINS_URL%'
        
                        // 👇 execução do analyzer
                        bat 'npm run analyze:real:trace:openai -- "../tests/ui-tests/reports/ui/playwright-report.json" --testResultsDir "../tests/ui-tests/test-results"'
                    }
                }
            }
        }

        stage('Debug Output') {
            steps {
                bat 'dir analyzer\\out'
            }
        }

        stage('Publish HTML Report') {
            steps {
                publishHTML([
                    allowMissing: false,
                    alwaysLinkToLastBuild: true,
                    keepAll: true,
                    reportDir: 'analyzer/out',
                    reportFiles: 'report.html',
                    reportName: 'AI Analyzer Report'
                ])
            }
        }

        stage('Archive Artifacts') {
            steps {
                archiveArtifacts artifacts: 'analyzer/out/**/*, tests/ui-tests/test-results/**/*', fingerprint: true
            }
        }

    }
}