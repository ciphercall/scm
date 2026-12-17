<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MaterialIssueItem;
use App\Models\MaterialIssue;
use App\Models\Vehicle;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicVehicleIssueController extends Controller
{
    /** Products reported under the separate "diesel" key. Add more IDs here if needed. */
    private const DIESEL_PRODUCT_IDS = [5808];

    /** Issue statuses that count (fully "reversed" issues are excluded). */
    private const COUNTED_STATUSES = ['issued', 'partially_issued', 'completed', 'partially_reversed'];

    public function index(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $v = validator($request->all(), [
            'vehicleId' => 'required|integer',
            'vehicleNo' => 'required|string|max:50',
            'from'      => 'nullable|date',
            'to'        => 'nullable|date|after_or_equal:from',
            'detail'    => 'nullable|boolean',
        ]);

        if ($v->fails()) {
            return $this->cors(response()->json(['message' => 'Validation failed', 'errors' => $v->errors()], 422));
        }

        $vehicleId = (int) $request->input('vehicleId');
        $vehicleNo = $this->normalizeVehicleNo((string) $request->input('vehicleNo'));

        // Confirm vehicle: id AND number must both match.
        $externalIds = Vehicle::query()
            ->where('externalTransportId', $vehicleId)
            ->whereRaw('UPPER(REGEXP_REPLACE("vehicleNo", \'[[:space:]]+\', \'\', \'g\')) = ?', [$vehicleNo])
            ->pluck('externalTransportId')
            ->unique()
            ->values()
            ->all();

        if (empty($externalIds)) {
            return $this->cors(response()->json([
                'message' => 'Vehicle not found or vehicle number does not match the vehicle id.',
            ], 404));
        }

        $from = $request->input('from');
        $to   = $request->input('to');

        $items = MaterialIssueItem::query()
            ->where('issuedQty', '>', 0)
            ->whereHas('issue', function ($q) use ($externalIds, $from, $to) {
                $q->whereIn('vehicleId', $externalIds)
                  ->whereIn('status', self::COUNTED_STATUSES);
                if ($from) $q->whereDate('issueDate', '>=', $from);
                if ($to)   $q->whereDate('issueDate', '<=', $to);
            })
            ->with('issue:id,issueNo,issueDate,status')
            ->get();

        $blank = fn () => [
            'issued'   => ['lines' => 0, 'qty' => 0.0, 'cost' => 0.0],
            'returned' => ['lines' => 0, 'qty' => 0.0, 'amount' => 0.0],
        ];
        $materials = $blank();
        $diesel    = $blank();
        $issues    = [];

        foreach ($items as $item) {
            $bucket = in_array((int) $item->productId, self::DIESEL_PRODUCT_IDS, true) ? 'diesel' : 'materials';
            $unit   = (float) $item->unitCost;
            $netQty = max(0, (float) $item->issuedQty - (float) ($item->reversedQty ?? 0));
            $cost   = $netQty * $unit;
            $retQty = (float) ($item->returnedQty ?? 0);
            $retAmt = $retQty * $unit;

            $ref = &$$bucket;
            $ref['issued']['lines']++;
            $ref['issued']['qty']  += $netQty;
            $ref['issued']['cost'] += $cost;
            if ($retQty > 0) {
                $ref['returned']['lines']++;
                $ref['returned']['qty']    += $retQty;
                $ref['returned']['amount'] += $retAmt;
            }
            unset($ref);

            if ($request->boolean('detail')) {
                $issue = $item->issue;
                $issues[$issue->id]['issueNo']   = $issue->issueNo;
                $issues[$issue->id]['issueDate'] = $issue->issueDate;
                $issues[$issue->id]['status']    = $issue->status;
                $issues[$issue->id]['items'][]   = [
                    'productId'      => $item->productId,
                    'isDiesel'       => $bucket === 'diesel',
                    'issuedQty'      => $netQty,
                    'unitCost'       => round($unit, 2),
                    'issueCost'      => round($cost, 2),
                    'returnedQty'    => $retQty,
                    'returnedAmount' => round($retAmt, 2),
                ];
            }
        }

        $round = function (array $b) {
            $b['issued']['qty']      = round($b['issued']['qty'], 3);
            $b['issued']['cost']     = round($b['issued']['cost'], 2);
            $b['returned']['qty']    = round($b['returned']['qty'], 3);
            $b['returned']['amount'] = round($b['returned']['amount'], 2);
            return $b;
        };
        $materials = $round($materials);
        $diesel    = $round($diesel);

        $totalIssue  = $materials['issued']['cost'] + $diesel['issued']['cost'];
        $totalReturn = $materials['returned']['amount'] + $diesel['returned']['amount'];

        $payload = [
            'message' => 'Success!',
            'data' => [
                'vehicle' => ['vehicleId' => $vehicleId, 'vehicleNo' => strtoupper(trim((string) $request->input('vehicleNo')))],
                'period'  => ['from' => $from, 'to' => $to],
                'issueCount' => $items->pluck('issue.id')->unique()->count(),
                'materials'  => $materials,   // everything except diesel
                'diesel'     => $diesel,      // separate key
                'totals' => [
                    'issueCost'    => round($totalIssue, 2),
                    'returnQty'    => round($materials['returned']['qty'] + $diesel['returned']['qty'], 3),
                    'returnAmount' => round($totalReturn, 2),
                    'netCost'      => round($totalIssue - $totalReturn, 2),

                    'withDiesel' => [
                        'issueCost'    => round($totalIssue, 2),
                        'returnAmount' => round($totalReturn, 2),
                        'netCost'      => round($totalIssue - $totalReturn, 2),
                    ],

                    'withoutDiesel' => [
                        'totalIssueCost'  => round($totalIssue, 2),                                   // all issues
                        'dieselIssueCost' => round($diesel['issued']['cost'], 2),                     // minus diesel
                        'mainIssueCost'   => round($totalIssue - $diesel['issued']['cost'], 2),       // = total - diesel
                        'returnAmount'    => round($materials['returned']['amount'], 2),              // main returns
                        'netIssueCost'    => round(($totalIssue - $diesel['issued']['cost']) - $materials['returned']['amount'], 2),
                    ],
                ],
            ],
        ];

        if ($request->boolean('detail')) {
            $payload['data']['issues'] = array_values($issues);
        }

        return $this->cors(response()->json($payload));
    }


    public function details(Request $request): JsonResponse|Response
    {
        if ($request->getMethod() === 'OPTIONS') {
            return $this->cors(response(null, 204));
        }

        $v = validator($request->all(), [
            'vehicleId' => 'required|integer',
            'vehicleNo' => 'required|string|max:50',
            'from'      => 'nullable|date',
            'to'        => 'nullable|date|after_or_equal:from',
            'type'      => 'nullable|in:all,diesel,materials',
            'per_page'  => 'nullable|integer|min:1|max:200',
        ]);

        if ($v->fails()) {
            return $this->cors(response()->json(['message' => 'Validation failed', 'errors' => $v->errors()], 422));
        }

        $externalIds = $this->resolveVehicleIds(
            (int) $request->input('vehicleId'),
            (string) $request->input('vehicleNo')
        );

        if (empty($externalIds)) {
            return $this->cors(response()->json([
                'message' => 'Vehicle not found or vehicle number does not match the vehicle id.',
            ], 404));
        }

        $from    = $request->input('from');
        $to      = $request->input('to');
        $type    = $request->input('type', 'all');
        $perPage = (int) $request->input('per_page', 50);

        $paginator = MaterialIssue::query()
            ->whereIn('vehicleId', $externalIds)
            ->whereIn('status', self::COUNTED_STATUSES)
            ->when($from, fn ($q) => $q->whereDate('issueDate', '>=', $from))
            ->when($to, fn ($q) => $q->whereDate('issueDate', '<=', $to))
            ->with([
                'sector:id,name',
                'items' => fn ($q) => $q->where('issuedQty', '>', 0),
                'items.product',
                'items.unit',
                'items.returnItems' => fn ($q) => $q
                    ->select('id', 'returnId', 'issueItemId', 'returnedQty', 'remarks', 'status')
                    ->where('returnedQty', '>', 0),
                'items.returnItems.return:id,returnNo,returnDate,returnReason,status',
            ])
            ->orderByDesc('issueDate')
            ->orderByDesc('id')
            ->paginate($perPage);

        $page = ['issueCost' => 0.0, 'dieselCost' => 0.0, 'returnAmount' => 0.0];

        $rows = $paginator->getCollection()->map(function ($issue) use ($type, &$page) {
            $sum = ['issueCost' => 0.0, 'dieselCost' => 0.0, 'returnAmount' => 0.0];

            $items = $issue->items->map(function ($item) use (&$sum, $type) {
                $isDiesel = in_array((int) $item->productId, self::DIESEL_PRODUCT_IDS, true);
                if (($type === 'diesel' && !$isDiesel) || ($type === 'materials' && $isDiesel)) {
                    return null;
                }

                $unit   = (float) $item->unitCost;
                $netQty = max(0, (float) $item->issuedQty - (float) ($item->reversedQty ?? 0));
                $cost   = $netQty * $unit;
                $retQty = (float) ($item->returnedQty ?? 0);
                $retAmt = $retQty * $unit;

                $sum['issueCost']    += $cost;
                $sum['returnAmount'] += $retAmt;
                if ($isDiesel) {
                    $sum['dieselCost'] += $cost;
                }

                $unitArr  = $item->unit ? $item->unit->toArray() : [];
                $unitName = $unitArr['uomName'] ?? $unitArr['name'] ?? $unitArr['unitName'] ?? null;
                
                return [
                    'productId'      => $item->productId,
                    'productName'    => $item->product?->productName,
                    'isDiesel'       => $isDiesel,
                    'unit'           => $unitName,
                    'batchNo'        => $item->batchNo,
                    'lotNo'          => $item->lotNo,
                    'serialNo'       => $item->serialNo,
                    'issuedQty'      => $netQty,
                    'unitCost'       => round($unit, 2),
                    'issueCost'      => round($cost, 2),
                    'returnedQty'    => $retQty,
                    'returnedAmount' => round($retAmt, 2),
                    'returns'        => $item->returnItems->map(fn ($r) => [
                        'returnNo'    => $r->return->returnNo ?? null,
                        'returnDate'  => $r->return->returnDate ?? null,
                        'returnedQty' => (float) $r->returnedQty,
                        'amount'      => round((float) $r->returnedQty * $unit, 2),
                        'reason'      => $r->return->returnReason ?? null,
                        'remarks'     => $r->remarks,
                    ])->values(),
                ];
            })->filter()->values();

            if ($items->isEmpty()) {
                return null;
            }

            foreach ($sum as $k => $val) {
                $page[$k] += $val;
            }


            return [
                'issueNo'    => $issue->issueNo,
                'issueDate'  => $issue->issueDate,
                'status'     => $issue->status,
                'sector'     => $issue->sector->name ?? null,
                'driverId'   => $issue->driverId,
                'mechanicId' => $issue->mechanicId,
                'oddoMeter'  => $issue->oddoMeter,
                'totals'     => [
                    'issueCost'    => round($sum['issueCost'], 2),
                    'dieselCost'   => round($sum['dieselCost'], 2),
                    'mainCost'     => round($sum['issueCost'] - $sum['dieselCost'], 2),
                    'returnAmount' => round($sum['returnAmount'], 2),
                ],
                'items' => $items,
            ];
        })->filter()->values();

        return $this->cors(response()->json([
            'message' => 'Success!',
            'data' => [
                'vehicle'    => [
                    'vehicleId' => (int) $request->input('vehicleId'),
                    'vehicleNo' => strtoupper(trim((string) $request->input('vehicleNo'))),
                ],
                'period'     => ['from' => $from, 'to' => $to],
                'type'       => $type,
                'pageTotals' => array_map(fn ($n) => round($n, 2), $page),
                'issues'     => $rows,
            ],
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page'    => $paginator->lastPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
            ],
        ]));
    }

    private function resolveVehicleIds(int $vehicleId, string $vehicleNo): array
    {
        return Vehicle::query()
            ->where('externalTransportId', $vehicleId)
            ->whereRaw('UPPER(REGEXP_REPLACE("vehicleNo", \'[[:space:]]+\', \'\', \'g\')) = ?', [$this->normalizeVehicleNo($vehicleNo)])
            ->pluck('externalTransportId')
            ->unique()
            ->values()
            ->all();
    }

    private function normalizeVehicleNo(string $no): string
    {
        return strtoupper(preg_replace('/\s+/', '', trim($no)));
    }

    private function cors($response)
    {
        return $response
            ->header('Access-Control-Allow-Origin', '*')
            ->header('Access-Control-Allow-Methods', 'GET, OPTIONS')
            ->header('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Requested-With');
    }
}