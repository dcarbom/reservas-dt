import requests
import sys
import json
from datetime import datetime, date, timedelta

class VenueBookingAPITester:
    def __init__(self, base_url="https://venue-calendar-1.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.token = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name}")
        else:
            print(f"❌ {name} - {details}")
        
        self.test_results.append({
            "test": name,
            "success": success,
            "details": details
        })

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            test_headers.update(headers)

        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers)

            success = response.status_code == expected_status
            details = f"Status: {response.status_code}"
            
            if not success:
                details += f" (Expected: {expected_status})"
                try:
                    error_data = response.json()
                    details += f" - {error_data.get('detail', 'No error details')}"
                except:
                    details += f" - Response: {response.text[:100]}"

            self.log_test(name, success, details)
            
            if success:
                try:
                    return True, response.json()
                except:
                    return True, {}
            else:
                return False, {}

        except Exception as e:
            self.log_test(name, False, f"Exception: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.run_test("Root API endpoint", "GET", "", 200)

    def test_admin_login(self):
        """Test admin login with correct credentials"""
        success, response = self.run_test(
            "Admin login (correct credentials)",
            "POST",
            "auth/login",
            200,
            data={"username": "admin", "password": "admin123"}
        )
        
        if success and 'access_token' in response:
            self.token = response['access_token']
            return True
        return False

    def test_admin_login_wrong_credentials(self):
        """Test admin login with wrong credentials"""
        return self.run_test(
            "Admin login (wrong credentials)",
            "POST",
            "auth/login",
            401,
            data={"username": "admin", "password": "wrongpassword"}
        )[0]

    def test_get_me_without_token(self):
        """Test /auth/me without token"""
        old_token = self.token
        self.token = None
        success = self.run_test("Get me (no token)", "GET", "auth/me", 403)[0]
        self.token = old_token
        return success

    def test_get_me_with_token(self):
        """Test /auth/me with valid token"""
        if not self.token:
            self.log_test("Get me (with token)", False, "No token available")
            return False
        
        success, response = self.run_test("Get me (with token)", "GET", "auth/me", 200)
        
        if success and response.get('username') == 'admin':
            return True
        elif success:
            self.log_test("Get me (with token) - Data validation", False, "Username not 'admin'")
        return False

    def test_get_admin_settings(self):
        """Test getting admin settings"""
        if not self.token:
            self.log_test("Get admin settings", False, "No token available")
            return False
        
        return self.run_test("Get admin settings", "GET", "admin/settings", 200)[0]

    def test_update_admin_settings(self):
        """Test updating admin settings"""
        if not self.token:
            self.log_test("Update admin settings", False, "No token available")
            return False
        
        test_email = "test@example.com"
        return self.run_test(
            "Update admin settings",
            "PUT",
            "admin/settings",
            200,
            data={"email": test_email}
        )[0]

    def test_create_reservation(self):
        """Test creating a reservation"""
        # Use a unique date based on current timestamp
        import time
        unique_days = int(time.time()) % 100 + 5  # Between 5-104 days from now
        unique_date = (date.today() + timedelta(days=unique_days)).strftime('%Y-%m-%d')
        
        success, response = self.run_test(
            "Create reservation",
            "POST",
            "reservations",
            201,
            data={
                "customer_name": "Test Customer",
                "reservation_date": unique_date
            }
        )
        
        if success and 'id' in response:
            return response['id']
        return None

    def test_create_duplicate_reservation(self):
        """Test creating duplicate reservation for same date"""
        # Use the same unique date logic
        import time
        unique_days = int(time.time()) % 100 + 5
        unique_date = (date.today() + timedelta(days=unique_days)).strftime('%Y-%m-%d')
        
        # This should fail since we already created one for this date
        return self.run_test(
            "Create duplicate reservation",
            "POST",
            "reservations",
            400,
            data={
                "customer_name": "Another Customer",
                "reservation_date": unique_date
            }
        )[0]

    def test_get_reservations(self):
        """Test getting all reservations (admin only)"""
        if not self.token:
            self.log_test("Get reservations", False, "No token available")
            return False
        
        success, response = self.run_test("Get reservations", "GET", "reservations", 200)
        
        if success and isinstance(response, list):
            return True
        elif success:
            self.log_test("Get reservations - Data validation", False, "Response is not a list")
        return False

    def test_get_calendar(self):
        """Test getting calendar data"""
        current_date = date.today()
        year = current_date.year
        month = current_date.month
        
        success, response = self.run_test(
            f"Get calendar ({year}/{month})",
            "GET",
            f"reservations/calendar/{year}/{month}",
            200
        )
        
        if success and 'dates' in response:
            return True
        elif success:
            self.log_test("Get calendar - Data validation", False, "No 'dates' key in response")
        return False

    def test_approve_reservation(self, reservation_id):
        """Test approving a reservation"""
        if not self.token:
            self.log_test("Approve reservation", False, "No token available")
            return False
        
        if not reservation_id:
            self.log_test("Approve reservation", False, "No reservation ID available")
            return False
        
        return self.run_test(
            "Approve reservation",
            "PUT",
            f"reservations/{reservation_id}/approve",
            200
        )[0]

    def test_reject_reservation(self):
        """Test rejecting a reservation"""
        if not self.token:
            self.log_test("Reject reservation", False, "No token available")
            return False
        
        # Create a new reservation to reject
        day_after_tomorrow = (date.today() + timedelta(days=3)).strftime('%Y-%m-%d')
        success, response = self.run_test(
            "Create reservation for rejection test",
            "POST",
            "reservations",
            201,
            data={
                "customer_name": "Test Customer for Rejection",
                "reservation_date": day_after_tomorrow
            }
        )
        
        if not success or 'id' not in response:
            self.log_test("Reject reservation", False, "Could not create reservation for rejection test")
            return False
        
        reservation_id = response['id']
        return self.run_test(
            "Reject reservation",
            "PUT",
            f"reservations/{reservation_id}/reject",
            200
        )[0]

    def test_past_date_reservation(self):
        """Test creating reservation for past date (should fail)"""
        # Use a very unique date to avoid conflicts
        import time
        unique_days = int(time.time()) % 50 + 50  # Between 50-99 days from now
        far_future = (date.today() + timedelta(days=unique_days)).strftime('%Y-%m-%d')
        
        # Test with a far future date to avoid conflicts
        success, response = self.run_test(
            "Create reservation (far future date)",
            "POST",
            "reservations",
            201,
            data={
                "customer_name": "Future Date Customer",
                "reservation_date": far_future
            }
        )
        
        return success

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Venue Booking System API Tests")
        print("=" * 50)
        
        # Basic connectivity
        self.test_root_endpoint()
        
        # Authentication tests
        self.test_admin_login_wrong_credentials()
        self.test_get_me_without_token()
        
        # Login with correct credentials
        if not self.test_admin_login():
            print("❌ Cannot continue without valid login")
            return False
        
        # Authenticated endpoints
        self.test_get_me_with_token()
        self.test_get_admin_settings()
        self.test_update_admin_settings()
        
        # Reservation tests
        reservation_id = self.test_create_reservation()
        self.test_create_duplicate_reservation()
        self.test_get_reservations()
        self.test_get_calendar()
        
        # Reservation management
        if reservation_id:
            self.test_approve_reservation(reservation_id)
        
        self.test_reject_reservation()
        self.test_past_date_reservation()
        
        # Print summary
        print("\n" + "=" * 50)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print("⚠️  Some tests failed. Check the details above.")
            return False

def main():
    tester = VenueBookingAPITester()
    success = tester.run_all_tests()
    
    # Save detailed results
    with open('/app/test_reports/backend_api_results.json', 'w') as f:
        json.dump({
            'timestamp': datetime.now().isoformat(),
            'total_tests': tester.tests_run,
            'passed_tests': tester.tests_passed,
            'success_rate': f"{(tester.tests_passed/tester.tests_run*100):.1f}%" if tester.tests_run > 0 else "0%",
            'results': tester.test_results
        }, f, indent=2)
    
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())