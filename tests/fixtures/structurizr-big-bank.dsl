workspace "Big Bank plc" "Internet banking" {
  !identifiers hierarchical
  !constant ENV "Live"
  model {
    properties {
      "structurizr.groupSeparator" "/"
    }
    customer = person "Personal Customer" "A customer of the bank." "Customer"
    enterprise "Big Bank plc" {
      supportStaff = person "Customer Service Staff" "Staff" "Bank Staff"
      mainframe = softwareSystem "Mainframe Banking System" "Stores core info." "Existing System"
      email = softwareSystem "E-mail System" "Exchange" "Existing System"
    }
    ibs = softwareSystem "Internet Banking System" "Allows customers" {
      singlePage = container "Single-Page Application" "UI" "JavaScript and Angular" "Web Browser"
      webApplication = container "Web Application" "Delivers" "Java and Spring MVC"
      database = container "Database" "Stores" "Oracle" "Database"
      apiApplication = container "API Application" "Provides" "Java" {
        signinController = component "Sign In Controller" "Allows" "Spring MVC Rest Controller"
        securityComponent = component "Security Component" "Auth" "Spring Bean"
        emailComponent = component "E-mail Component" "Sends" "Spring Bean"
        signinController -> securityComponent "Uses"
        securityComponent -> ibs.database "Reads from" "JDBC"
        emailComponent -> email "Sends e-mail using"
      }
      webApplication -> singlePage "Delivers"
      singlePage -> apiApplication "Makes API calls to" "JSON/HTTPS"
      singlePage -> apiApplication.signinController "Signs in"
      apiApplication -> mainframe "Uses"
    }
    customer -> ibs.webApplication "Visits" "HTTPS"
    customer -> ibs.singlePage "Views balances"
    ibs.apiApplication.emailComponent -> customer "Sends e-mails to"
    live = deploymentEnvironment "Live" {
      deploymentNode "Customer's computer" "" "Microsoft Windows" {
        deploymentNode "Web Browser" "" "Chrome" {
          containerInstance ibs.singlePage
        }
      }
      deploymentNode "Big Bank plc" "" "Big Bank data center" {
        deploymentNode "bigbank-api***" "" "Ubuntu" "" 8 {
          deploymentNode "Apache Tomcat" "" "Tomcat 8.x" {
            containerInstance ibs.apiApplication
          }
        }
        deploymentNode "bigbank-db01" "" "Ubuntu" {
          deploymentNode "Oracle" "" "Oracle 12c" {
            containerInstance ibs.database
          }
        }
      }
    }
  }
  views {
    systemLandscape "SystemLandscape" {
      include *
      autoLayout
    }
    systemContext ibs "SystemContext" {
      include *
      autolayout lr
    }
    container ibs "Containers" {
      include *
      autolayout lr
    }
    component ibs.apiApplication "Components" {
      include *
      autolayout lr
    }
    dynamic ibs.apiApplication "SignIn" "Sign in" {
      autolayout lr
      ibs.singlePage -> ibs.apiApplication.signinController "Submits credentials to"
      ibs.apiApplication.signinController -> ibs.apiApplication.securityComponent "Validates"
      ibs.apiApplication.securityComponent -> ibs.database "select * from users"
    }
    deployment ibs "Live" "LiveDeployment" {
      include *
      autolayout lr
    }
    filtered "Containers" include "Database" "FilteredDb"
    styles {
      element "Person" {
        shape person
        background #08427b
        color #ffffff
      }
      element "Existing System" {
        background #999999
        color #ffffff
      }
      element "Web Browser" {
        shape WebBrowser
      }
      element "Database" {
        shape Cylinder
      }
      relationship "Relationship" {
        color #ff0000
      }
    }
  }
}
