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

        stage('Install Playwright dependencies') {
            steps {
                dir('C:/dev/workspace/taskmanagerplus-tests/ui-tests') {
                    bat 'npm install'
                    bat 'npx playwright install'
                }
            }
        }

        stage('Run Playwright Tests') {
            steps {
                dir('C:/dev/workspace/taskmanagerplus-tests/ui-tests') {
                    bat 'npx playwright test || exit 0'
                }
            }
        }

        stage('Run AI Analyzer') {
            steps {
                dir('C:/dev/workspace/taskmanagerplus-ai-analyzer') {
                    bat 'npm install'
                    bat 'npm run analyze:real:trace:openai -- "C:/dev/workspace/taskmanagerplus-tests/ui-tests/reports/ui/playwright-report.json" --testResultsDir "C:/dev/workspace/taskmanagerplus-tests/ui-tests/test-results"'
                }
            }
        }

        stage('Debug Output') {
            steps {
                bat 'dir C:\\dev\\workspace\\taskmanagerplus-ai-analyzer\\out'
            }
        }
        
        stage('Publish HTML Report') {
            steps {
                publishHTML([
                    allowMissing: false,
                    alwaysLinkToLastBuild: true,
                    keepAll: true,
                    reportDir: 'C:/dev/workspace/taskmanagerplus-ai-analyzer/out',
                    reportFiles: 'report.html',
                    reportName: 'AI Analyzer Report'
                ])
            }
        }

    }
}