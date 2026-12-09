import type { LanguageId, SampleProgram } from '../types/ide';

export const SAMPLES_CATALOG: SampleProgram[] = [
  // ===================== C SAMPLES =====================
  {
    id: 'c-hello',
    title: 'Hello World',
    category: 'Basics',
    language: 'c',
    cppMode: 'gcc',
    description: 'Classic first C17 program in Dev-C++ mode.',
    code: `#include <stdio.h>

int main() {
    printf("Hello, Engineering World!\\n");
    return 0;
}
`,
    expectedOutput: 'Hello, Engineering World!',
  },
  {
    id: 'c-turbo-conio',
    title: 'Turbo C++ conio.h Showcase',
    category: 'Turbo C & Input',
    language: 'c',
    cppMode: 'turbo',
    description: 'Turbo C++ mode using void main(), clrscr(), textcolor(), gotoxy(), cprintf(), and getch().',
    code: `#include <stdio.h>
#include <conio.h>

void main() {
    clrscr();
    textcolor(LIGHTCYAN);
    cprintf("=== TURBO C++ SHOWCASE ===\\n");
    textcolor(YELLOW);
    cprintf("Welcome to CodeForge Offline IDE!\\n");
    textcolor(LIGHTGREEN);
    cprintf("clrscr(), textcolor(), gotoxy(), and getch() work offline.\\n");
    textcolor(LIGHTGRAY);
    printf("Sum of 15 + 27 = %d\\n", 15 + 27);
    getch();
}
`,
  },
  {
    id: 'c-interactive-scanf',
    title: 'Interactive Input (scanf)',
    category: 'Turbo C & Input',
    language: 'c',
    description: 'Reads two integers using scanf and prints their sum and average.',
    sampleStdin: '24 36',
    code: `#include <stdio.h>

int main() {
    int a, b;
    printf("Enter two numbers: ");
    scanf("%d %d", &a, &b);
    printf("Sum = %d\\n", a + b);
    printf("Average = %.2f\\n", (a + b) / 2.0);
    return 0;
}
`,
  },
  {
    id: 'c-matrix-ops',
    title: 'Matrix Addition & Multiplication',
    category: 'Arrays & Matrices',
    language: 'c',
    description: 'Adds and multiplies two 2x2 matrices using 2D arrays.',
    code: `#include <stdio.h>

int main() {
    int A[2][2] = {{1, 2}, {3, 4}};
    int B[2][2] = {{5, 6}, {7, 8}};
    int add[2][2], mul[2][2];

    for (int i = 0; i < 2; i++) {
        for (int j = 0; j < 2; j++) {
            add[i][j] = A[i][j] + B[i][j];
            mul[i][j] = 0;
            for (int k = 0; k < 2; k++) {
                mul[i][j] += A[i][k] * B[k][j];
            }
        }
    }

    printf("Matrix A + B:\\n");
    for (int i = 0; i < 2; i++) {
        printf("%d %d\\n", add[i][0], add[i][1]);
    }
    printf("Matrix A * B:\\n");
    for (int i = 0; i < 2; i++) {
        printf("%d %d\\n", mul[i][0], mul[i][1]);
    }
    return 0;
}
`,
  },
  {
    id: 'c-sort',
    title: 'Bubble Sort & Selection Sort',
    category: 'Sorting & Searching',
    language: 'c',
    description: 'Sorts an array with both Bubble Sort and Selection Sort.',
    code: `#include <stdio.h>

void printArray(const char *label, int a[], int n) {
    printf("%s: ", label);
    for (int i = 0; i < n; i++) printf("%d ", a[i]);
    printf("\\n");
}

void bubbleSort(int a[], int n) {
    for (int i = 0; i < n - 1; i++)
        for (int j = 0; j < n - i - 1; j++)
            if (a[j] > a[j + 1]) {
                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;
            }
}

void selectionSort(int a[], int n) {
    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++)
            if (a[j] < a[minIdx]) minIdx = j;
        int t = a[i]; a[i] = a[minIdx]; a[minIdx] = t;
    }
}

int main() {
    int a1[] = {64, 25, 12, 22, 11};
    int a2[] = {64, 25, 12, 22, 11};
    int n = 5;
    bubbleSort(a1, n);
    selectionSort(a2, n);
    printArray("Bubble Sort   ", a1, n);
    printArray("Selection Sort", a2, n);
    return 0;
}
`,
  },
  {
    id: 'c-search',
    title: 'Linear & Binary Search',
    category: 'Sorting & Searching',
    language: 'c',
    description: 'Searches a sorted array with Linear Search and Binary Search.',
    code: `#include <stdio.h>

int linearSearch(int a[], int n, int key) {
    for (int i = 0; i < n; i++)
        if (a[i] == key) return i;
    return -1;
}

int binarySearch(int a[], int n, int key) {
    int low = 0, high = n - 1;
    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (a[mid] == key) return mid;
        if (a[mid] < key) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}

int main() {
    int arr[] = {10, 20, 30, 40, 50, 60};
    int n = 6, key = 40;
    printf("Linear search for %d -> index %d\\n", key, linearSearch(arr, n, key));
    printf("Binary search for %d -> index %d\\n", key, binarySearch(arr, n, key));
    return 0;
}
`,
  },
  {
    id: 'c-array-stats',
    title: 'Max, Min & Sum of an Array',
    category: 'Arrays & Matrices',
    language: 'c',
    description: 'Finds maximum, minimum, sum, and average of an integer array.',
    code: `#include <stdio.h>

int main() {
    int arr[] = {14, 7, 29, 3, 42, 18};
    int n = 6, max = arr[0], min = arr[0], sum = 0;
    for (int i = 0; i < n; i++) {
        if (arr[i] > max) max = arr[i];
        if (arr[i] < min) min = arr[i];
        sum += arr[i];
    }
    printf("Max = %d\\nMin = %d\\nSum = %d\\nAvg = %.2f\\n", max, min, sum, (double)sum / n);
    return 0;
}
`,
  },
  {
    id: 'c-functions',
    title: 'Functions (All 4 Types)',
    category: 'Functions & Recursion',
    language: 'c',
    description: 'Functions with/without arguments and with/without return values.',
    code: `#include <stdio.h>

void greet(void) { printf("1. No args, no return: Hello!\\n"); }
void printSquare(int x) { printf("2. With arg, no return: %d^2 = %d\\n", x, x * x); }
int getPiApprox(void) { return 3; }
int add(int a, int b) { return a + b; }

int main() {
    greet();
    printSquare(7);
    printf("3. No args, with return: pi ~ %d\\n", getPiApprox());
    printf("4. With args & return: 12 + 8 = %d\\n", add(12, 8));
    return 0;
}
`,
  },
  {
    id: 'c-recursion',
    title: 'Recursion: Factorial & Fibonacci',
    category: 'Functions & Recursion',
    language: 'c',
    description: 'Computes factorial(6) and first 8 Fibonacci numbers recursively.',
    code: `#include <stdio.h>

long factorial(int n) {
    return (n <= 1) ? 1 : n * factorial(n - 1);
}

int fib(int n) {
    return (n <= 1) ? n : fib(n - 1) + fib(n - 2);
}

int main() {
    printf("Factorial(6) = %ld\\n", factorial(6));
    printf("Fibonacci: ");
    for (int i = 0; i < 8; i++) printf("%d ", fib(i));
    printf("\\n");
    return 0;
}
`,
  },
  {
    id: 'c-strings-pointers-struct',
    title: 'Strings, Pointers & Structures',
    category: 'Strings & Pointers',
    language: 'c',
    description: 'Demonstrates string reversal, swap using pointers, and a Student struct.',
    code: `#include <stdio.h>
#include <string.h>

struct Student {
    int roll;
    char name[30];
    float cgpa;
};

void swap(int *a, int *b) {
    int t = *a; *a = *b; *b = t;
}

int main() {
    char word[] = "ENGINEERING";
    int len = (int)strlen(word);
    printf("Original: %s, Reversed: ", word);
    for (int i = len - 1; i >= 0; i--) putchar(word[i]);
    printf("\\n");

    int x = 10, y = 25;
    swap(&x, &y);
    printf("After pointer swap: x=%d, y=%d\\n", x, y);

    struct Student s = {101, "Uday Guru", 9.2f};
    printf("Student: #%d %s (CGPA %.1f)\\n", s.roll, s.name, s.cgpa);
    return 0;
}
`,
  },

  // ===================== C++ SAMPLES =====================
  {
    id: 'cpp-hello',
    title: 'Hello World (Dev-C++ bits/stdc++.h)',
    category: 'Basics',
    language: 'cpp',
    cppMode: 'gcc',
    description: 'Dev-C++ mode using #include <bits/stdc++.h> and std namespace.',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    cout << "Hello from C++17 (Dev-C++ mode)!" << endl;
    return 0;
}
`,
    expectedOutput: 'Hello from C++17 (Dev-C++ mode)!',
  },
  {
    id: 'cpp-turbo-iostream',
    title: 'Turbo C++ (iostream.h & conio.h)',
    category: 'Turbo C & Input',
    language: 'cpp',
    cppMode: 'turbo',
    description: 'Classic Turbo C++ mode with #include <iostream.h>, <conio.h>, void main(), clrscr(), and getch().',
    code: `#include <iostream.h>
#include <conio.h>

void main() {
    clrscr();
    cout << "Hello from Turbo C++ mode!" << endl;
    int a = 12, b = 18;
    cout << "Sum = " << (a + b) << endl;
    getch();
}
`,
  },
  {
    id: 'cpp-interactive-cin',
    title: 'Interactive Input (cin)',
    category: 'Turbo C & Input',
    language: 'cpp',
    description: 'Reads name and marks using cin and computes grade.',
    sampleStdin: 'Uday\n92',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    string name;
    int marks;
    cout << "Enter first name and marks: ";
    cin >> name >> marks;
    cout << "Student: " << name << ", Marks: " << marks
         << ", Grade: " << (marks >= 90 ? "A+" : "A") << endl;
    return 0;
}
`,
  },
  {
    id: 'cpp-matrix-ops',
    title: 'Matrix Addition & Multiplication',
    category: 'Arrays & Matrices',
    language: 'cpp',
    description: '2D matrix addition and multiplication in C++17.',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    int A[2][2] = {{2, 4}, {1, 3}};
    int B[2][2] = {{5, 1}, {2, 6}};
    cout << "A + B:\\n";
    for (int i = 0; i < 2; i++)
        cout << A[i][0] + B[i][0] << " " << A[i][1] + B[i][1] << "\\n";
    cout << "A * B:\\n";
    for (int i = 0; i < 2; i++) {
        for (int j = 0; j < 2; j++) {
            int sum = 0;
            for (int k = 0; k < 2; k++) sum += A[i][k] * B[k][j];
            cout << sum << (j == 0 ? " " : "\\n");
        }
    }
    return 0;
}
`,
  },
  {
    id: 'cpp-sort-search',
    title: 'Bubble/Selection Sort & Binary Search',
    category: 'Sorting & Searching',
    language: 'cpp',
    description: 'Bubble Sort, Selection Sort, Linear Search, and Binary Search in C++.',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    vector<int> a = {45, 12, 78, 23, 9, 56};
    vector<int> b = a;

    // Bubble Sort
    for (size_t i = 0; i + 1 < a.size(); i++)
        for (size_t j = 0; j + 1 + i < a.size(); j++)
            if (a[j] > a[j + 1]) swap(a[j], a[j + 1]);

    // Selection Sort
    for (size_t i = 0; i + 1 < b.size(); i++) {
        size_t m = i;
        for (size_t j = i + 1; j < b.size(); j++)
            if (b[j] < b[m]) m = j;
        swap(b[i], b[m]);
    }

    cout << "Sorted: ";
    for (int x : a) cout << x << " ";
    cout << "\\nMin=" << a.front() << " Max=" << a.back()
         << " Sum=" << accumulate(a.begin(), a.end(), 0) << "\\n";

    int target = 23;
    int l = 0, r = (int)a.size() - 1, idx = -1;
    while (l <= r) {
        int mid = l + (r - l) / 2;
        if (a[mid] == target) { idx = mid; break; }
        if (a[mid] < target) l = mid + 1; else r = mid - 1;
    }
    cout << "Binary search for " << target << " -> index " << idx << "\\n";
    return 0;
}
`,
  },
  {
    id: 'cpp-recursion-funcs',
    title: 'Functions, Recursion, Strings & Pointers',
    category: 'Functions & Recursion',
    language: 'cpp',
    description: 'Factorial, Fibonacci, string palindrome check, and pointer arithmetic.',
    code: `#include <bits/stdc++.h>
using namespace std;

long long fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
int fib(int n) { return n <= 1 ? n : fib(n - 1) + fib(n - 2); }
void doubleByPtr(int *p) { *p *= 2; }

int main() {
    cout << "5! = " << fact(5) << ", fib(7) = " << fib(7) << "\\n";
    string s = "madam", rev = s;
    reverse(rev.begin(), rev.end());
    cout << s << " is palindrome? " << (s == rev ? "Yes" : "No") << "\\n";
    int v = 21;
    doubleByPtr(&v);
    cout << "Doubled via pointer: " << v << "\\n";
    return 0;
}
`,
  },
  {
    id: 'cpp-oop',
    title: 'Classes, Structs & OOP (Inheritance)',
    category: 'Structs & OOP',
    language: 'cpp',
    description: 'Demonstrates C++ classes, constructors, encapsulation, and virtual methods.',
    code: `#include <bits/stdc++.h>
using namespace std;

struct Point { double x, y; };

class Shape {
public:
    virtual double area() const = 0;
    virtual string name() const = 0;
    virtual ~Shape() = default;
};

class Rectangle : public Shape {
    double w, h;
public:
    Rectangle(double width, double height) : w(width), h(height) {}
    double area() const override { return w * h; }
    string name() const override { return "Rectangle"; }
};

class Circle : public Shape {
    double r;
public:
    explicit Circle(double radius) : r(radius) {}
    double area() const override { return 3.14159 * r * r; }
    string name() const override { return "Circle"; }
};

int main() {
    Rectangle rect(6, 4);
    Circle circ(5);
    Point p{3.0, 4.0};
    cout << fixed << setprecision(2);
    cout << rect.name() << " area = " << rect.area() << "\\n";
    cout << circ.name() << " area = " << circ.area() << "\\n";
    cout << "Point distance = " << hypot(p.x, p.y) << "\\n";
    return 0;
}
`,
  },

  // ===================== PYTHON SAMPLES =====================
  {
    id: 'py-hello',
    title: 'Hello World',
    category: 'Basics',
    language: 'python',
    description: 'Simple Python 3 greeting and loop.',
    code: `print("Hello from Python 3!")
for i in range(1, 6):
    print(f"Square of {i} = {i * i}")
`,
  },
  {
    id: 'py-input',
    title: 'Interactive Input (input())',
    category: 'Turbo C & Input',
    language: 'python',
    description: 'Reads student name and two numbers using input().',
    sampleStdin: 'Uday Guru\n18\n27',
    code: `name = input("Enter your name: ")
a = int(input("Enter first number: "))
b = int(input("Enter second number: "))
print(f"Hi {name}! {a} + {b} = {a + b}")
`,
  },
  {
    id: 'py-matrix',
    title: 'Matrix Addition & Multiplication',
    category: 'Arrays & Matrices',
    language: 'python',
    description: '2D list matrix addition and multiplication.',
    code: `A = [[1, 2], [3, 4]]
B = [[5, 6], [7, 8]]

add = [[A[i][j] + B[i][j] for j in range(2)] for i in range(2)]
mul = [[sum(A[i][k] * B[k][j] for k in range(2)) for j in range(2)] for i in range(2)]

print("A + B =", add)
print("A * B =", mul)
`,
  },
  {
    id: 'py-sort-search',
    title: 'Bubble/Selection Sort, Search & Stats',
    category: 'Sorting & Searching',
    language: 'python',
    description: 'Bubble Sort, Selection Sort, Linear/Binary Search, Max/Min/Sum.',
    code: `def bubble_sort(arr):
    a = arr[:]
    for i in range(len(a)):
        for j in range(len(a) - i - 1):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]
    return a

def selection_sort(arr):
    a = arr[:]
    for i in range(len(a)):
        m = min(range(i, len(a)), key=lambda idx: a[idx])
        a[i], a[m] = a[m], a[i]
    return a

def binary_search(arr, key):
    lo, hi = 0, len(arr) - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if arr[mid] == key:
            return mid
        if arr[mid] < key:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1

nums = [38, 14, 62, 5, 29, 19]
sorted_nums = bubble_sort(nums)
print("Bubble sort   :", sorted_nums)
print("Selection sort:", selection_sort(nums))
print(f"Min={min(nums)}, Max={max(nums)}, Sum={sum(nums)}")
print("Binary search for 29 -> index", binary_search(sorted_nums, 29))
`,
  },
  {
    id: 'py-recursion-strings',
    title: 'Functions, Recursion & Strings',
    category: 'Functions & Recursion',
    language: 'python',
    description: 'Factorial, Fibonacci, vowel counting, and palindrome check.',
    code: `def factorial(n):
    return 1 if n <= 1 else n * factorial(n - 1)

def fibonacci(n):
    return n if n <= 1 else fibonacci(n - 1) + fibonacci(n - 2)

text = "Engineering"
vowels = sum(1 for ch in text.lower() if ch in "aeiou")
print("Factorial(6) =", factorial(6))
print("Fibonacci(0..7) =", [fibonacci(i) for i in range(8)])
print(f"'{text}' reversed = '{text[::-1]}', vowels = {vowels}")
`,
  },
  {
    id: 'py-oop',
    title: 'Classes & OOP (Inheritance)',
    category: 'Structs & OOP',
    language: 'python',
    description: 'Student and EngineeringStudent classes with methods and inheritance.',
    code: `class Student:
    def __init__(self, name, roll):
        self.name = name
        self.roll = roll

    def describe(self):
        return f"#{self.roll} {self.name}"

class EngineeringStudent(Student):
    def __init__(self, name, roll, branch, cgpa):
        super().__init__(name, roll)
        self.branch = branch
        self.cgpa = cgpa

    def describe(self):
        return f"{super().describe()} | Branch: {self.branch} | CGPA: {self.cgpa:.2f}"

s = EngineeringStudent("Uday Guru", 101, "Computer Science", 9.35)
print(s.describe())
`,
  },
  {
    id: 'py-matplotlib-plot',
    title: 'NumPy + Matplotlib Engineering Plot',
    category: 'Scientific & Data',
    language: 'python',
    requiresPacks: ['python', 'python-numpy', 'python-matplotlib'],
    description: 'Plots a damped sine wave using offline NumPy & Matplotlib packs (shown in Plots tab!).',
    code: `import numpy as np
import matplotlib.pyplot as plt

t = np.linspace(0, 4 * np.pi, 300)
y1 = np.exp(-0.18 * t) * np.sin(2 * t)
y2 = np.exp(-0.18 * t) * np.cos(2 * t)

plt.figure(figsize=(7, 4))
plt.plot(t, y1, label="Damped Sine", linewidth=2)
plt.plot(t, y2, "--", label="Damped Cosine", linewidth=1.8)
plt.title("Damped Harmonic Oscillation (Offline Matplotlib)")
plt.xlabel("Time (s)")
plt.ylabel("Amplitude")
plt.grid(True, alpha=0.35)
plt.legend()
plt.show()
print("Rendered damped wave plot! Peak amplitude:", round(float(np.max(y1)), 4))
`,
  },

  // ===================== JAVA SAMPLES =====================
  {
    id: 'java-hello',
    title: 'Hello World (Any Class Name)',
    category: 'Basics',
    language: 'java',
    description: 'Demonstrates automatic file naming from any public class & ignoring package lines.',
    code: `package com.engineering.lab;

public class HelloEngineering {
    public static void main(String[] args) {
        System.out.println("Hello from Java (OpenJDK javac + TeaVM)!");
    }
}
`,
    expectedOutput: 'Hello from Java (OpenJDK javac + TeaVM)!',
  },
  {
    id: 'java-scanner',
    title: 'Interactive Input (Scanner)',
    category: 'Turbo C & Input',
    language: 'java',
    description: 'Reads two integers with java.util.Scanner and prints their sum & product.',
    sampleStdin: '15 25',
    code: `import java.util.Scanner;

public class SumCalculator {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("Enter two integers: ");
        int a = sc.nextInt();
        int b = sc.nextInt();
        System.out.println("Sum = " + (a + b));
        System.out.println("Product = " + (a * b));
    }
}
`,
  },
  {
    id: 'java-matrix',
    title: 'Matrix Addition & Multiplication',
    category: 'Arrays & Matrices',
    language: 'java',
    description: '2D array matrix addition and multiplication in Java.',
    code: `public class MatrixLab {
    public static void main(String[] args) {
        int[][] A = {{1, 2}, {3, 4}};
        int[][] B = {{5, 6}, {7, 8}};

        System.out.println("A + B:");
        for (int i = 0; i < 2; i++) {
            System.out.println((A[i][0] + B[i][0]) + " " + (A[i][1] + B[i][1]));
        }

        System.out.println("A * B:");
        for (int i = 0; i < 2; i++) {
            for (int j = 0; j < 2; j++) {
                int s = 0;
                for (int k = 0; k < 2; k++) s += A[i][k] * B[k][j];
                System.out.print(s + (j == 0 ? " " : "\\n"));
            }
        }
    }
}
`,
  },
  {
    id: 'java-sort-search',
    title: 'Sorting, Searching & Array Stats',
    category: 'Sorting & Searching',
    language: 'java',
    description: 'Bubble Sort, Binary Search, Min, Max, and Sum in Java.',
    code: `import java.util.Arrays;

public class SortAndSearch {
    static int binarySearch(int[] arr, int key) {
        int lo = 0, hi = arr.length - 1;
        while (lo <= hi) {
            int mid = (lo + hi) / 2;
            if (arr[mid] == key) return mid;
            if (arr[mid] < key) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }

    public static void main(String[] args) {
        int[] arr = {42, 11, 89, 27, 5, 64};
        int min = arr[0], max = arr[0], sum = 0;
        for (int v : arr) {
            if (v < min) min = v;
            if (v > max) max = v;
            sum += v;
        }
        for (int i = 0; i < arr.length - 1; i++) {
            for (int j = 0; j < arr.length - 1 - i; j++) {
                if (arr[j] > arr[j + 1]) {
                    int t = arr[j]; arr[j] = arr[j + 1]; arr[j + 1] = t;
                }
            }
        }
        System.out.println("Sorted: " + Arrays.toString(arr));
        System.out.println("Min=" + min + ", Max=" + max + ", Sum=" + sum);
        System.out.println("Binary search for 27 -> index " + binarySearch(arr, 27));
    }
}
`,
  },
  {
    id: 'java-oop-recursion',
    title: 'Classes, OOP & Recursion',
    category: 'Structs & OOP',
    language: 'java',
    description: 'Encapsulation, inheritance, recursion (factorial & Fibonacci), and strings.',
    code: `class Vehicle {
    String brand;
    Vehicle(String brand) { this.brand = brand; }
    String info() { return "Vehicle: " + brand; }
}

class ElectricCar extends Vehicle {
    int rangeKm;
    ElectricCar(String brand, int rangeKm) {
        super(brand);
        this.rangeKm = rangeKm;
    }
    @Override
    String info() { return brand + " EV (Range: " + rangeKm + " km)"; }
}

public class OopDemo {
    static long fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }

    public static void main(String[] args) {
        ElectricCar car = new ElectricCar("VoltDrive", 480);
        System.out.println(car.info());
        System.out.println("Factorial(6) = " + fact(6));
        String s = "CodeForge";
        System.out.println("String length of " + s + " = " + s.length());
    }
}
`,
  },

  // ===================== JAVASCRIPT SAMPLES =====================
  {
    id: 'js-hello',
    title: 'Hello World & Array Stats',
    category: 'Basics',
    language: 'javascript',
    description: 'Runs instantly in a sandboxed Web Worker (zero download required).',
    code: `console.log("Hello from JavaScript!");
const nums = [10, 25, 8, 42, 17];
const sum = nums.reduce((a, b) => a + b, 0);
console.log("Numbers:", nums.join(", "));
console.log("Sum:", sum, "Max:", Math.max(...nums), "Min:", Math.min(...nums));
`,
  },
  {
    id: 'js-matrix-sort',
    title: 'Matrix Multiply, Sorting & Binary Search',
    category: 'Arrays & Matrices',
    language: 'javascript',
    description: '2D matrix multiplication, selection sort, and binary search in JS.',
    code: `const A = [[1, 2], [3, 4]];
const B = [[5, 6], [7, 8]];
const mul = A.map((row, i) =>
  B[0].map((_, j) => row.reduce((acc, val, k) => acc + val * B[k][j], 0))
);
console.log("Matrix A * B:", JSON.stringify(mul));

const arr = [55, 19, 82, 4, 31];
for (let i = 0; i < arr.length; i++) {
  let m = i;
  for (let j = i + 1; j < arr.length; j++) if (arr[j] < arr[m]) m = j;
  [arr[i], arr[m]] = [arr[m], arr[i]];
}
console.log("Sorted:", arr.join(", "));

function binarySearch(a, key) {
  let lo = 0, hi = a.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid] === key) return mid;
    if (a[mid] < key) lo = mid + 1; else hi = mid - 1;
  }
  return -1;
}
console.log("Index of 31:", binarySearch(arr, 31));
`,
  },
  {
    id: 'js-input-recursion',
    title: 'Interactive Input & Recursion',
    category: 'Turbo C & Input',
    language: 'javascript',
    description: 'Reads n via readline() and prints factorial & Fibonacci sequence.',
    sampleStdin: '7',
    code: `const n = parseInt(readline("Enter n: "), 10);
const fact = (k) => (k <= 1 ? 1 : k * fact(k - 1));
const fib = (k) => (k <= 1 ? k : fib(k - 1) + fib(k - 2));

console.log(\`\${n}! = \${fact(n)}\`);
const seq = Array.from({ length: n }, (_, i) => fib(i));
console.log("Fibonacci:", seq.join(" "));
`,
  },

  // ===================== SQL SAMPLES =====================
  {
    id: 'sql-students',
    title: 'Engineering Lab Database (JOIN & GROUP BY)',
    category: 'Scientific & Data',
    language: 'sql',
    description: 'Real SQLite WASM tables, joins, and aggregate statistics.',
    code: `CREATE TABLE departments (
    dept_id INTEGER PRIMARY KEY,
    dept_name TEXT NOT NULL
);

CREATE TABLE students (
    roll_no INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    dept_id INTEGER,
    marks INTEGER
);

INSERT INTO departments VALUES (1, 'CSE'), (2, 'ECE'), (3, 'MECH');
INSERT INTO students VALUES
    (101, 'Uday Guru', 1, 95),
    (102, 'Priya S', 1, 91),
    (103, 'Rohan K', 2, 87),
    (104, 'Divya N', 2, 92),
    (105, 'Arjun V', 3, 84);

SELECT d.dept_name AS Department,
       COUNT(s.roll_no) AS Students,
       ROUND(AVG(s.marks), 1) AS Avg_Marks,
       MAX(s.marks) AS Top_Score
FROM departments d
JOIN students s ON d.dept_id = s.dept_id
GROUP BY d.dept_name
ORDER BY Avg_Marks DESC;
`,
  },

  // ===================== LUA SAMPLES =====================
  {
    id: 'lua-sort-recursion',
    title: 'Lua 5.4 Sorting, Recursion & Tables',
    category: 'Sorting & Searching',
    language: 'lua',
    description: 'Runs in real Lua 5.4 WebAssembly (Wasmoon).',
    code: `local function fact(n)
    if n <= 1 then return 1 end
    return n * fact(n - 1)
end

local nums = {42, 15, 88, 7, 29}
table.sort(nums)

print("Sorted numbers:", table.concat(nums, ", "))
print("Min =", nums[1], "Max =", nums[#nums])
print("Factorial(6) =", fact(6))
`,
  },
];

export function getSamplesForLanguage(language: LanguageId): SampleProgram[] {
  return SAMPLES_CATALOG.filter((s) => s.language === language);
}
