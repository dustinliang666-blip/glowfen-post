# Invoice intake requirements

## Traceability matrix

| ID | Requirement | Approved sources | Scenarios |
| --- | --- | --- | ---: |
| REQ-001 | The intake system shall preserve a single invoice record for each vendor ID and invoice number pair. | POL §2.1 | 1 |
| REQ-002 | The upload endpoint shall accept a valid PDF at or below 10 MiB and reject files larger than 10 MiB with the documented message. | POL §2.2, POL §2.2 | 2 |

## Acceptance scenarios

### REQ-001

- **Given** A saved invoice for vendor V-32 with invoice number 00041
- **When** A second upload uses the same vendor ID and invoice number
- **Then** The count of invoice records for V-32 / 00041 remains one.

### REQ-002

- **Given** A valid PDF exactly 10 MiB in size
- **When** An eligible user submits the PDF
- **Then** The upload passes the size check.

### REQ-002

- **Given** A valid PDF of 10 MiB plus one byte
- **When** An eligible user submits the PDF
- **Then** The endpoint rejects the file and returns "File exceeds the 10 MiB limit."

## Decisions needed

- **Q-001** What retention period should apply to rejected uploads, and when does it start? Owner role — Finance and Legal.
